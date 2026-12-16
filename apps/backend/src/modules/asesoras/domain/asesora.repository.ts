import { Asesora } from './asesora';
import type { TipoDocumento } from './reglas-inscripcion';

/** Puerto: lo que el dominio necesita para guardar y buscar asesoras. */
export abstract class AsesoraRepository {
  /** Busca por tipo y número de documento (una persona = un registro). */
  abstract buscarPorDocumento(tipo: TipoDocumento, numero: string): Promise<Asesora | null>;
  /**
   * Inserta una asesora nueva y devuelve el código asignado por la base.
   * Lanza VinculacionVigente si otra inscripción simultánea de la misma persona ganó (UNIQUE).
   */
  abstract crear(asesora: Asesora): Promise<string>;
  /**
   * Guarda un reingreso solo si la asesora SIGUE retirada (escritura condicional).
   * Lanza VinculacionVigente si otra petición la reactivó primero.
   */
  abstract guardarReingreso(asesora: Asesora): Promise<void>;
}
