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

export interface RegistrationResult {
  codigo: string;
  estado: 'activa' | 'pendiente_cartera';
  categoria: 'Bronce' | 'Plata' | 'Oro';
}

export const asesorasApi = {
  /** La Idempotency-Key hace seguro reenviar tras una caída: no se duplica la inscripción. */
  register: (body: unknown, idempotencyKey: string) =>
    request<RegistrationResult>('/v1/asesoras', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  list: (zonaId: string, pagina: number, signal?: AbortSignal) =>
    request<AsesorasPage>(
      `/v1/zonas/${encodeURIComponent(zonaId)}/asesoras?estado=activa,pendiente_cartera&pagina=${pagina}&tamano=${PAGE_SIZE}`,
      { signal },
    ),
};
