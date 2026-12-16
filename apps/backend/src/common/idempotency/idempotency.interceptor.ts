import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { from, lastValueFrom, Observable } from 'rxjs';
import { Prisma } from '../../generated/prisma/client';
import { DataProtection } from '../../infrastructure/crypto/data-protection';
import { isUniqueViolation } from '../../infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { DomainError } from '../domain-error';
import type { Gerente } from '../gerente/gerente.guard';

export const IDEMPOTENCY_HEADER = 'idempotency-key';
const TTL_MS = 24 * 60 * 60 * 1000;
const CLAVE_VALIDA = /^[\w-]{8,128}$/;

class ClaveIdempotenciaInvalida extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'IDEMPOTENCY_KEY_INVALIDA';
  constructor() {
    super('Idempotency-Key debe tener de 8 a 128 caracteres alfanuméricos o guiones');
  }
}

class ClaveReutilizada extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'IDEMPOTENCY_KEY_REUTILIZADA';
  constructor() {
    super('La Idempotency-Key ya se usó con otros datos');
  }
}

class SolicitudEnProceso extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'SOLICITUD_EN_PROCESO';
  constructor() {
    super(
      'Ya se está procesando una solicitud con esta Idempotency-Key; reintente en unos segundos',
    );
  }
}

/**
 * Reintentos seguros con conexión intermitente: si la tableta reenvía la misma inscripción
 * (misma Idempotency-Key), se devuelve la respuesta original en vez de un 409 o un duplicado.
 * La clave se registra ANTES de ejecutar: su PK deja pasar solo una de dos peticiones simultáneas.
 * Si la operación falla, la clave se libera para permitir el reintento.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly protection: DataProtection,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { gerente?: Gerente }>();
    const clave = request.header(IDEMPOTENCY_HEADER);
    if (!clave) return next.handle();
    return from(
      this.procesar(clave, request, context.switchToHttp().getResponse<Response>(), next),
    );
  }

  private async procesar(
    clave: string,
    request: Request & { gerente?: Gerente },
    response: Response,
    next: CallHandler,
  ) {
    if (!CLAVE_VALIDA.test(clave)) throw new ClaveIdempotenciaInvalida();
    const alcance = `${request.gerente?.usuario ?? 'anonimo'}:${request.method}:${request.path}`;
    // HMAC del cuerpo: compara solicitudes sin guardar documento ni cuenta.
    const huellaSolicitud = this.protection.blindIndex(JSON.stringify(request.body));

    try {
      await this.prisma.claveIdempotencia.create({
        data: {
          alcance,
          clave,
          huellaSolicitud,
          estado: 'PROCESANDO',
          expiraEn: new Date(Date.now() + TTL_MS),
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      return this.repetir(alcance, clave, huellaSolicitud, response);
    }

    try {
      const respuesta: unknown = await lastValueFrom(next.handle(), { defaultValue: undefined });
      await this.prisma.claveIdempotencia.update({
        where: { alcance_clave: { alcance, clave } },
        data: {
          estado: 'COMPLETADA',
          codigoRespuesta: HttpStatus.CREATED,
          respuesta:
            respuesta === undefined ? Prisma.JsonNull : (respuesta as Prisma.InputJsonValue),
        },
      });
      return respuesta;
    } catch (error) {
      await this.prisma.claveIdempotencia
        .delete({ where: { alcance_clave: { alcance, clave } } })
        .catch((e: unknown) => {
          this.logger.warn(`No se pudo liberar la clave de idempotencia: ${String(e)}`);
        });
      throw error;
    }
  }

  private async repetir(
    alcance: string,
    clave: string,
    huella: string,
    response: Response,
  ): Promise<unknown> {
    const previa = await this.prisma.claveIdempotencia.findUnique({
      where: { alcance_clave: { alcance, clave } },
    });
    if (!previa || previa.estado === 'PROCESANDO') throw new SolicitudEnProceso();
    if (previa.huellaSolicitud !== huella) throw new ClaveReutilizada();
    response.setHeader('Idempotent-Replayed', 'true');
    return previa.respuesta;
  }
}
