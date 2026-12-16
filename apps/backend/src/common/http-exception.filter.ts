import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { DomainError, DomainErrorKind, FieldError } from './domain-error';

const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
  invalid: 400,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
};

const CODE_BY_STATUS: Record<number, string> = {
  400: 'DATOS_INVALIDOS',
  401: 'NO_AUTENTICADO',
  403: 'ZONA_NO_AUTORIZADA',
  404: 'NO_ENCONTRADO',
  409: 'CONFLICTO',
  413: 'CUERPO_DEMASIADO_GRANDE',
};

/** Formato de error común del contrato: {"error", "mensaje", "campos": [{"campo", "mensaje"}]}. */
interface ErrorBody {
  error: string;
  mensaje: string;
  campos: FieldError[];
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.toError(exception);

    if (status >= 500) {
      // El detalle técnico solo va al log (con el id de la petición); nunca al cliente.
      const requestId = response.locals.requestId as string | undefined;
      this.logger.error(
        `req=${requestId} ${exception instanceof Error ? exception.stack : String(exception)}`,
      );
    }
    response.status(status).json(body);
  }

  private toError(exception: unknown): [number, ErrorBody] {
    if (exception instanceof DomainError) {
      return [
        STATUS_BY_KIND[exception.kind],
        { error: exception.code, mensaje: exception.message, campos: exception.campos },
      ];
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as {
        message?: string | string[];
        campos?: FieldError[];
      };
      return [
        status,
        {
          error: CODE_BY_STATUS[status] ?? 'ERROR',
          mensaje: body.campos
            ? 'La solicitud contiene datos inválidos'
            : String(body.message ?? exception.message),
          campos: body.campos ?? [],
        },
      ];
    }
    return [500, { error: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado', campos: [] }];
  }
}
