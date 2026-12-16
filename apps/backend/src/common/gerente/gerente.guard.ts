import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export const GERENTE_HEADER = 'x-gerente';

/** Gerente autenticada que hace la petición y la única zona en la que puede operar. */
export interface Gerente {
  username: string;
  zonaId: string;
}

/**
 * Identifica a la gerente por la cabecera X-Gerente. Supuesto (DECISIONES.md): un gateway/SSO
 * ya la autenticó y propaga su identidad; aquí se resuelve su zona. Sin cabecera o con un usuario
 * desconocido → 401. Que la zona pedida sea la suya lo verifica cada caso de uso (403).
 */
@Injectable()
export class GerenteGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { gerente?: Gerente }>();
    const username = request.header(GERENTE_HEADER)?.trim();
    if (!username) throw new UnauthorizedException('Falta la identificación de la gerente');

    const zona = await this.prisma.zona.findUnique({
      where: { usuarioGerente: username },
      select: { id: true },
    });
    if (!zona) throw new UnauthorizedException('Gerente no reconocida');
    request.gerente = { username, zonaId: zona.id };
    return true;
  }
}

export const CurrentGerente = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Gerente =>
    context.switchToHttp().getRequest<{ gerente: Gerente }>().gerente,
);
