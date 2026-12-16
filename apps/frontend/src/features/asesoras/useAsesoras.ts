import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import type { Ref } from 'vue';
import { asesorasApi } from './asesoras.api';

/** Claves de caché en un solo lugar: invalidar ['asesoras', zonaId] refresca todas sus páginas. */
export const asesoraKeys = {
  zona: (zonaId: string) => ['asesoras', zonaId] as const,
  page: (zonaId: string, pagina: number) => ['asesoras', zonaId, pagina] as const,
};

/**
 * Una página a la vez desde el servidor (nunca la zona completa: ver INCIDENTE.md).
 * keepPreviousData evita que la tabla se vacíe mientras llega la siguiente página.
 */
export function useAsesorasPage(zonaId: Ref<string>, pagina: Ref<number>) {
  return useQuery({
    queryKey: () => asesoraKeys.page(zonaId.value, pagina.value),
    queryFn: ({ signal }) => asesorasApi.list(zonaId.value, pagina.value, signal),
    placeholderData: keepPreviousData,
  });
}
