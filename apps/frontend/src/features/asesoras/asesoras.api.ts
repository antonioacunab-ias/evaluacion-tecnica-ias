import { request } from '@/shared/http';

/** Fila del listado (contrato GET /api/v1/zonas/{zonaId}/asesoras). */
export interface AsesoraSummary {
  codigo: string;
  nombreCompleto: string;
  celular: string;
  estado: 'activa' | 'pendiente_cartera' | 'retirada';
  categoria: 'Bronce' | 'Plata' | 'Oro';
}

export interface AsesorasPage {
  items: AsesoraSummary[];
  pagina: number;
  tamano: number;
  total: number;
}

export const PAGE_SIZE = 50;

export const asesorasApi = {
  list: (zonaId: string, pagina: number, signal?: AbortSignal) =>
    request<AsesorasPage>(
      `/v1/zonas/${encodeURIComponent(zonaId)}/asesoras?estado=activa,pendiente_cartera&pagina=${pagina}&tamano=${PAGE_SIZE}`,
      { signal },
    ),
};
