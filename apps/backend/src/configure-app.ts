import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { FieldError } from './common/domain-error';
import { HttpExceptionFilter } from './common/http-exception.filter';
import type { Env } from './config/env.schema';

/** Convierte los errores de class-validator al formato del contrato: [{ campo, mensaje }]. */
function toFieldErrors(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap((error) => {
    const campo = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((mensaje) => ({ campo, mensaje }));
    return [...own, ...toFieldErrors(error.children ?? [], campo)];
  });
}

/** Configuración común a main.ts y a las pruebas e2e: lo que se prueba es lo que se ejecuta. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.setGlobalPrefix('api');
  app.use(helmet()); // cabeceras de seguridad HTTP
  // Datos personales: que ninguna respuesta quede en la caché HTTP de una tableta compartida.
  app.use(
    (
      _req: unknown,
      res: { setHeader: (name: string, value: string) => void },
      next: () => void,
    ) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  );
  app.enableCors({ origin: config.get('CORS_ORIGINS', { infer: true }) });
  // whitelist + forbidNonWhitelisted: se rechazan los campos que el DTO no declara.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new BadRequestException({ campos: toFieldErrors(errors) }),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Aurora Catálogo — Asesoras').build(),
  );
  SwaggerModule.setup('api/docs', app, document);
}
