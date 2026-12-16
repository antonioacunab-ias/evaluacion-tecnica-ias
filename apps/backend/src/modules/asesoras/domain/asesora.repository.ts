import { Asesora } from './asesora';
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
}
