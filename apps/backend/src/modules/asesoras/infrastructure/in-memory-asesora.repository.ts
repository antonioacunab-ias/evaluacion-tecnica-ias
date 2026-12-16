import { Asesora } from '../domain/asesora';
import { VinculacionVigente } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import type { TipoDocumento } from '../domain/reglas-inscripcion';

/** Doble de prueba: mismo contrato que el adaptador Prisma (unicidad por documento, reingreso condicional). */
export class InMemoryAsesoraRepository extends AsesoraRepository {
  private readonly filas = new Map<string, Asesora>();
  private secuencia = 90019;

  constructor(iniciales: Asesora[] = []) {
    super();
    for (const asesora of iniciales) this.filas.set(asesora.codigo as string, asesora);
  }

  buscarPorDocumento(tipo: TipoDocumento, numero: string): Promise<Asesora | null> {
    const fila = [...this.filas.values()].find(
      (a) => a.snapshot.tipoDocumento === tipo && a.snapshot.numeroDocumento === numero,
    );
    return Promise.resolve(fila ? Asesora.restore(fila.snapshot) : null);
  }

  crear(asesora: Asesora): Promise<string> {
    const s = asesora.snapshot;
    const repetida = [...this.filas.values()].some(
      (a) =>
        a.snapshot.tipoDocumento === s.tipoDocumento &&
        a.snapshot.numeroDocumento === s.numeroDocumento,
    );
    if (repetida) return Promise.reject(new VinculacionVigente());
    const codigo = `A-${String(this.secuencia++).padStart(7, '0')}`;
    this.filas.set(codigo, Asesora.restore({ ...s, codigo }));
    return Promise.resolve(codigo);
  }

  guardarReingreso(asesora: Asesora): Promise<void> {
    const actual = this.filas.get(asesora.codigo as string);
    if (!actual || actual.estado !== 'retirada') return Promise.reject(new VinculacionVigente());
    this.filas.set(asesora.codigo as string, Asesora.restore(asesora.snapshot));
    return Promise.resolve();
  }

  obtener(codigo: string): Asesora | undefined {
    return this.filas.get(codigo);
  }
}
