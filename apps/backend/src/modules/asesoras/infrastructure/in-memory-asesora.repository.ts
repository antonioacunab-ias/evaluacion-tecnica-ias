import { Asesora, AsesoraStatus } from '../domain/asesora';
import type { AsesoraSummary } from '../domain/asesora-summary';
import { ActiveMembershipExists } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import type { DocumentType } from '../domain/registration-rules';

/** Doble de prueba: mismo contrato que el adaptador Prisma (unicidad por documento, reingreso condicional). */
export class InMemoryAsesoraRepository extends AsesoraRepository {
  private readonly rows = new Map<string, Asesora>();
  private sequence = 90019;

  constructor(initial: Asesora[] = []) {
    super();
    for (const asesora of initial) this.rows.set(asesora.codigo as string, asesora);
  }

  findByDocument(type: DocumentType, number: string): Promise<Asesora | null> {
    const row = [...this.rows.values()].find(
      (a) => a.snapshot.tipoDocumento === type && a.snapshot.numeroDocumento === number,
    );
    return Promise.resolve(row ? Asesora.restore(row.snapshot) : null);
  }

  create(asesora: Asesora): Promise<string> {
    const s = asesora.snapshot;
    const duplicated = [...this.rows.values()].some(
      (a) =>
        a.snapshot.tipoDocumento === s.tipoDocumento &&
        a.snapshot.numeroDocumento === s.numeroDocumento,
    );
    if (duplicated) return Promise.reject(new ActiveMembershipExists());
    const code = `A-${String(this.sequence++).padStart(7, '0')}`;
    this.rows.set(code, Asesora.restore({ ...s, codigo: code }));
    return Promise.resolve(code);
  }

  saveRejoin(asesora: Asesora): Promise<void> {
    const current = this.rows.get(asesora.codigo as string);
    if (!current || current.estado !== 'retirada')
      return Promise.reject(new ActiveMembershipExists());
    this.rows.set(asesora.codigo as string, Asesora.restore(asesora.snapshot));
    return Promise.resolve();
  }

  listByZona(
    zonaId: string,
    estados: AsesoraStatus[],
    page: number,
    size: number,
  ): Promise<{ items: AsesoraSummary[]; total: number }> {
    const matches = [...this.rows.values()]
      .map((a) => a.snapshot)
      .filter((s) => s.zonaId === zonaId && estados.includes(s.estado))
      .sort((a, b) => a.apellidos.localeCompare(b.apellidos) || a.nombres.localeCompare(b.nombres));
    const items = matches.slice((page - 1) * size, page * size).map((s) => ({
      codigo: s.codigo as string,
      nombreCompleto: `${s.nombres} ${s.apellidos}`,
      celular: s.celular,
      estado: s.estado,
      categoria: s.categoria,
    }));
    return Promise.resolve({ items, total: matches.length });
  }

  getByCode(code: string): Asesora | undefined {
    return this.rows.get(code);
  }
}
