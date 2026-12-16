import { Injectable } from '@nestjs/common';
import type { Asesora as AsesoraRow } from '../../../generated/prisma/client';
import { DataProtection } from '../../../infrastructure/crypto/data-protection';
import { isUniqueViolation } from '../../../infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { Asesora } from '../domain/asesora';
import { VinculacionVigente } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import type { TipoDocumento } from '../domain/reglas-inscripcion';

const soloFecha = (fecha: Date | null) => (fecha ? fecha.toISOString().slice(0, 10) : null);

/** Adaptador Prisma: cifra documento y cuenta al guardar y traduce errores técnicos al dominio. */
@Injectable()
export class PrismaAsesoraRepository extends AsesoraRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly protection: DataProtection,
  ) {
    super();
  }

  async buscarPorDocumento(tipo: TipoDocumento, numero: string): Promise<Asesora | null> {
    const fila = await this.prisma.asesora.findUnique({
      where: { documentoHash: this.protection.documentIndex(tipo, numero) },
    });
    return fila ? this.aDominio(fila, numero) : null;
  }

  async crear(asesora: Asesora): Promise<string> {
    try {
      const { codigo } = await this.prisma.asesora.create({
        data: this.aFila(asesora),
        select: { codigo: true },
      });
      return codigo;
    } catch (error) {
      // Dos inscripciones simultáneas de la misma persona: la base deja pasar solo una.
      if (isUniqueViolation(error)) throw new VinculacionVigente();
      throw error;
    }
  }

  async guardarReingreso(asesora: Asesora): Promise<void> {
    const s = asesora.snapshot;
    const { count } = await this.prisma.asesora.updateMany({
      where: { codigo: s.codigo as string, estado: 'retirada' },
      data: { ...this.aFila(asesora), fechaRetiro: null },
    });
    // Otra petición la reactivó entre la lectura y la escritura.
    if (count === 0) throw new VinculacionVigente();
  }

  private aFila(asesora: Asesora) {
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
  private aDominio(fila: AsesoraRow, numeroDocumento: string): Asesora {
    return Asesora.restore({
      codigo: fila.codigo,
      tipoDocumento: fila.tipoDocumento,
      numeroDocumento,
      nombres: fila.nombres,
      apellidos: fila.apellidos,
      fechaNacimiento: soloFecha(fila.fechaNacimiento) as string,
      celular: fila.celular,
      correo: fila.correo ?? undefined,
      zonaId: fila.zonaId,
      estado: fila.estado,
      categoria: fila.categoria,
      saldoPendiente: fila.saldoPendiente,
      fechaRetiro: soloFecha(fila.fechaRetiro),
      cuentaPago: null,
      autorizacionDatosEn: fila.autorizacionDatosEn,
    });
  }
}
