import { Injectable } from '@nestjs/common';
import type { Gerente } from '../../../common/gerente/gerente.guard';
import { ZonaNoAutorizada } from '../../../common/gerente/zona-no-autorizada.error';
import { Asesora, Categoria, EstadoAsesora } from '../domain/asesora';
import { InscripcionInvalida } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import {
  CuentaPago,
  hoyEnColombia,
  SolicitudInscripcion,
  TipoDocumento,
  validarSolicitud,
} from '../domain/reglas-inscripcion';

export interface ResultadoInscripcion {
  codigo: string;
  estado: EstadoAsesora;
  categoria: Categoria;
}

@Injectable()
export class InscribirAsesoraUseCase {
  constructor(private readonly asesoras: AsesoraRepository) {}

  /**
   * 1) La zona debe ser la de la gerente (403). 2) Reglas de inscripción (400).
   * 3) Si la persona ya existe: reingreso si está retirada, 409 si no. 4) Si no existe: inscripción nueva.
   * Las carreras entre peticiones simultáneas las resuelve la base (UNIQUE y escritura condicional).
   */
  async execute(
    solicitud: SolicitudInscripcion,
    gerente: Gerente,
    ahora = new Date(),
  ): Promise<ResultadoInscripcion> {
    if (solicitud.zonaId !== gerente.zonaId) throw new ZonaNoAutorizada();

    const errores = validarSolicitud(solicitud, hoyEnColombia(ahora));
    if (errores.length) throw new InscripcionInvalida(errores);

    const tipo = solicitud.tipoDocumento as TipoDocumento;
    const datos = {
      tipoDocumento: tipo,
      numeroDocumento: solicitud.numeroDocumento,
      nombres: solicitud.nombres.trim(),
      apellidos: solicitud.apellidos.trim(),
      fechaNacimiento: solicitud.fechaNacimiento,
      celular: solicitud.celular,
      correo: solicitud.correo || undefined,
    };
    const cuenta = solicitud.cuentaPago as CuentaPago;

    const existente = await this.asesoras.buscarPorDocumento(tipo, solicitud.numeroDocumento);
    if (existente) {
      existente.reingresar(datos, gerente.zonaId, cuenta, ahora);
      await this.asesoras.guardarReingreso(existente);
      return {
        codigo: existente.codigo as string,
        estado: existente.estado,
        categoria: existente.categoria,
      };
    }

    const nueva = Asesora.inscribir(datos, gerente.zonaId, cuenta, ahora);
    const codigo = await this.asesoras.crear(nueva);
    return { codigo, estado: nueva.estado, categoria: nueva.categoria };
  }
}
