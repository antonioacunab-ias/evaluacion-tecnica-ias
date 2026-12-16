import { Asesora, AsesoraStatus } from './asesora';
import type { AsesoraSummary } from './asesora-summary';
import type { DocumentType } from './registration-rules';

/** Puerto: lo que el dominio necesita para guardar y buscar asesoras. */
export abstract class AsesoraRepository {
  /** Busca por tipo y número de documento (una persona = un registro). */
  abstract findByDocument(tipo: DocumentType, numero: string): Promise<Asesora | null>;
  /**
   * Inserta una asesora nueva y devuelve el código asignado por la base.
   * Lanza ActiveMembershipExists si otra inscripción simultánea de la misma persona ganó (UNIQUE).
   */
  abstract create(asesora: Asesora): Promise<string>;
  /**
   * Guarda un reingreso solo si la asesora SIGUE retirada (escritura condicional).
   * Lanza ActiveMembershipExists si otra petición la reactivó primero.
   */
  abstract saveRejoin(asesora: Asesora): Promise<void>;

  /**
   * Página del listado de una zona, ordenada por apellidos, nombres y código (orden estable).
   * Devuelve solo las columnas del resumen y el total de coincidencias.
   */
  abstract listByZona(
    zonaId: string,
    estados: AsesoraStatus[],
    page: number,
    size: number,
  ): Promise<{ items: AsesoraSummary[]; total: number }>;
}
