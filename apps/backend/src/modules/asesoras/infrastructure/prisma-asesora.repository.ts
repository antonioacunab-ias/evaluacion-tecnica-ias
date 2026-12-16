import { Injectable } from '@nestjs/common';
import type { Asesora as AsesoraRow } from '../../../generated/prisma/client';
import { DataProtection } from '../../../infrastructure/crypto/data-protection';
import { isUniqueViolation } from '../../../infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { Asesora, AsesoraStatus } from '../domain/asesora';
import type { AsesoraSummary } from '../domain/asesora-summary';
import { ActiveMembershipExists } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import type { DocumentType } from '../domain/registration-rules';

const dateOnly = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** Adaptador Prisma: cifra documento y cuenta al guardar y traduce errores técnicos al dominio. */
@Injectable()
export class PrismaAsesoraRepository extends AsesoraRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly protection: DataProtection,
  ) {
    super();
  }

  async findByDocument(type: DocumentType, number: string): Promise<Asesora | null> {
    const row = await this.prisma.asesora.findUnique({
      where: { documentoHash: this.protection.documentIndex(type, number) },
    });
    return row ? this.toDomain(row, number) : null;
  }

  async create(asesora: Asesora): Promise<string> {
    try {
      const { codigo } = await this.prisma.asesora.create({
        data: this.toRow(asesora),
        select: { codigo: true },
      });
      return codigo;
    } catch (error) {
      // Dos inscripciones simultáneas de la misma persona: la base deja pasar solo una.
      if (isUniqueViolation(error)) throw new ActiveMembershipExists();
      throw error;
    }
  }

  async saveRejoin(asesora: Asesora): Promise<void> {
    const s = asesora.snapshot;
    // No se escriben saldo ni categoría: los gestionan otros procesos (pagos, ventas) y podrían
    // haber cambiado entre la lectura y esta escritura. Solo cambian contacto, cuenta, zona y estado.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { saldoPendiente, categoria, ...data } = this.toRow(asesora);
    const { count } = await this.prisma.asesora.updateMany({
      where: { codigo: s.codigo as string, estado: 'retirada' },
      data: { ...data, fechaRetiro: null },
    });
    // Otra petición la reactivó entre la lectura y la escritura.
    if (count === 0) throw new ActiveMembershipExists();
  }

  async listByZona(
    zonaId: string,
    estados: AsesoraStatus[],
    page: number,
    size: number,
  ): Promise<{ items: AsesoraSummary[]; total: number }> {
    const where = { zonaId, estado: { in: estados } };
    // Usa el índice (zona_id, estado, apellidos, nombres, codigo): filtro y orden sin ordenar en memoria.
    // Solo se leen las columnas del resumen: nunca documento ni cuenta.
    const [rows, total] = await Promise.all([
      this.prisma.asesora.findMany({
        where,
        select: {
          codigo: true,
          nombres: true,
          apellidos: true,
          celular: true,
          estado: true,
          categoria: true,
        },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { codigo: 'asc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.asesora.count({ where }),
    ]);
    return {
      items: rows.map((r) => ({
        codigo: r.codigo,
        nombreCompleto: `${r.nombres} ${r.apellidos}`,
        celular: r.celular,
        estado: r.estado,
        categoria: r.categoria,
      })),
      total,
    };
  }

  private toRow(asesora: Asesora) {
    const s = asesora.snapshot;
    return {
      tipoDocumento: s.tipoDocumento,
      documentoHash: this.protection.documentIndex(s.tipoDocumento, s.numeroDocumento),
      documentoCifrado: this.protection.encrypt(s.numeroDocumento),
      nombres: s.nombres,
      apellidos: s.apellidos,
      fechaNacimiento: new Date(`${s.fechaNacimiento}T00:00:00Z`),
      celular: s.celular,
      correo: s.correo ?? null,
      zonaId: s.zonaId,
      estado: s.estado,
      categoria: s.categoria,
      saldoPendiente: s.saldoPendiente,
      cuentaPagoCifrada: s.cuentaPago
        ? this.protection.encrypt(JSON.stringify(s.cuentaPago))
        : null,
      autorizacionDatosEn: s.autorizacionDatosEn,
    };
  }

  /** La cuenta no se descifra: en este sistema nadie la lee (la consulta el área de pagos). */
  private toDomain(row: AsesoraRow, documentNumber: string): Asesora {
    return Asesora.restore({
      codigo: row.codigo,
      tipoDocumento: row.tipoDocumento,
      numeroDocumento: documentNumber,
      nombres: row.nombres,
      apellidos: row.apellidos,
      fechaNacimiento: dateOnly(row.fechaNacimiento) as string,
      celular: row.celular,
      correo: row.correo ?? undefined,
      zonaId: row.zonaId,
      estado: row.estado,
      categoria: row.categoria,
      saldoPendiente: row.saldoPendiente,
      fechaRetiro: dateOnly(row.fechaRetiro),
      cuentaPago: null,
      autorizacionDatosEn: row.autorizacionDatosEn,
    });
  }
}
