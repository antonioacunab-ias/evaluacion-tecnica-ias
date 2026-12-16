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
const VALID_KEY = /^[\w-]{8,128}$/;

class InvalidIdempotencyKey extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'IDEMPOTENCY_KEY_INVALIDA';
  constructor() {
    super('Idempotency-Key debe tener de 8 a 128 caracteres alfanuméricos o guiones');
  }
}

class IdempotencyKeyReused extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'IDEMPOTENCY_KEY_REUTILIZADA';
  constructor() {
    super('La Idempotency-Key ya se usó con otros datos');
  }
}

class RequestInProgress extends DomainError {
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
    const key = request.header(IDEMPOTENCY_HEADER);
    if (!key) return next.handle();
    return from(this.handle(key, request, context.switchToHttp().getResponse<Response>(), next));
  }

  private async handle(
    key: string,
    request: Request & { gerente?: Gerente },
    response: Response,
    next: CallHandler,
  ) {
    if (!VALID_KEY.test(key)) throw new InvalidIdempotencyKey();
    const scope = `${request.gerente?.username ?? 'anonymous'}:${request.method}:${request.path}`;
    // HMAC del cuerpo: compara solicitudes sin guardar documento ni cuenta.
    const requestHash = this.protection.blindIndex(JSON.stringify(request.body));

    try {
      await this.prisma.idempotencyKey.create({
        data: {
          scope,
          key,
          requestHash,
          status: 'PROCESSING',
          expiresAt: new Date(Date.now() + TTL_MS),
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      return this.replay(scope, key, requestHash, response);
    }

    try {
      const body: unknown = await lastValueFrom(next.handle(), { defaultValue: undefined });
      await this.prisma.idempotencyKey.update({
        where: { scope_key: { scope, key } },
        data: {
          status: 'COMPLETED',
          responseCode: HttpStatus.CREATED,
          responseBody: body === undefined ? Prisma.JsonNull : (body as Prisma.InputJsonValue),
        },
      });
      return body;
    } catch (error) {
      await this.prisma.idempotencyKey
        .delete({ where: { scope_key: { scope, key } } })
        .catch((e: unknown) => {
          this.logger.warn(`No se pudo liberar la clave de idempotencia: ${String(e)}`);
        });
      throw error;
    }
  }

  private async replay(
    scope: string,
    key: string,
    requestHash: string,
    response: Response,
  ): Promise<unknown> {
    const previous = await this.prisma.idempotencyKey.findUnique({
      where: { scope_key: { scope, key } },
    });
    if (!previous || previous.status === 'PROCESSING') throw new RequestInProgress();
    if (previous.requestHash !== requestHash) throw new IdempotencyKeyReused();
    response.setHeader('Idempotent-Replayed', 'true');
    return previous.responseBody;
  }
}
