import { Injectable } from '@nestjs/common';
import type { Gerente } from '../../../common/gerente/gerente.guard';
import { ForbiddenZone } from '../../../common/gerente/forbidden-zone.error';
import type { AsesoraStatus } from '../domain/asesora';
import { AsesoraSummary, maskPhone, Page } from '../domain/asesora-summary';
import { AsesoraRepository } from '../domain/asesora.repository';

export const DEFAULT_ESTADOS: AsesoraStatus[] = ['activa', 'pendiente_cartera'];

@Injectable()
export class ListAsesorasUseCase {
  constructor(private readonly asesoras: AsesoraRepository) {}

  /** La gerente solo ve su zona (403). El celular sale enmascarado. */
  async execute(
    zonaId: string,
    gerente: Gerente,
    query: { estados: AsesoraStatus[]; pagina: number; tamano: number },
  ): Promise<Page<AsesoraSummary>> {
    if (zonaId !== gerente.zonaId) throw new ForbiddenZone();
    const { items, total } = await this.asesoras.listByZona(
      zonaId,
      query.estados,
      query.pagina,
      query.tamano,
    );
    return {
      items: items.map((item) => ({ ...item, celular: maskPhone(item.celular) })),
      pagina: query.pagina,
      tamano: query.tamano,
      total,
    };
  }
}
