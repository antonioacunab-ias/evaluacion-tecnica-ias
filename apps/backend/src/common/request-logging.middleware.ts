import { randomUUID } from 'node:crypto';
import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
// Solo se acepta un id entrante con formato seguro, para no copiar texto arbitrario a logs y cabeceras.
const SAFE_ID = /^[\w-]{1,64}$/;

/**
 * Da un id a cada petición y, al terminar, escribe una línea de log:
 *   POST /api/users 409 9ms req=b21c…
 * El mismo id va en la cabecera de respuesta y en los errores (http-exception.filter.ts),
 * así un error que reporta un usuario se puede encontrar en los logs.
 */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.locals.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const start = performance.now();
    res.on('finish', () => {
      const ms = Math.round(performance.now() - start);
      const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms req=${requestId}`;
      if (res.statusCode >= 500) this.logger.error(line);
      else if (res.statusCode >= 400) this.logger.warn(line);
      else this.logger.log(line);
    });
    next();
  }
}
