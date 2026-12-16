import { VinculacionVigente } from './asesora.errors';
import type { CuentaPago, TipoDocumento } from './reglas-inscripcion';

export type EstadoAsesora = 'activa' | 'pendiente_cartera' | 'retirada';
export type Categoria = 'Bronce' | 'Plata' | 'Oro';

export interface DatosPersonales {
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  celular: string;
  correo?: string;
}

interface AsesoraProps extends DatosPersonales {
  /** null hasta que la base asigne el código en la primera inscripción. */
  codigo: string | null;
  zonaId: string;
  estado: EstadoAsesora;
  categoria: Categoria;
  saldoPendiente: number;
  fechaRetiro: string | null;
  cuentaPago: CuentaPago | null;
  autorizacionDatosEn: Date | null;
}

/** Entidad Asesora: protege las reglas de inscripción y reingreso. */
export class Asesora {
  private constructor(private props: AsesoraProps) {}

  /** Primera inscripción: código nuevo (lo asigna la base), categoría Bronce, estado activa. */
  static inscribir(
    datos: DatosPersonales,
    zonaId: string,
    cuentaPago: CuentaPago,
    autorizadoEn: Date,
  ): Asesora {
    return new Asesora({
      ...datos,
      codigo: null,
      zonaId,
      estado: 'activa',
      categoria: 'Bronce',
      saldoPendiente: 0,
      fechaRetiro: null,
      cuentaPago,
      autorizacionDatosEn: autorizadoEn,
    });
  }

  static restore(props: AsesoraProps): Asesora {
    return new Asesora(props);
  }

  /**
   * Reingreso de una persona retirada: conserva código, categoría, historial y saldo; queda en la
   * zona donde se inscribe; si tiene saldo pendiente queda en pendiente_cartera, si no, activa.
   * Si ya está activa o en pendiente de cartera, no puede volver a inscribirse (409).
   */
  reingresar(
    datos: DatosPersonales,
    zonaId: string,
    cuentaPago: CuentaPago,
    autorizadoEn: Date,
  ): void {
    if (this.props.estado !== 'retirada') throw new VinculacionVigente();
    this.props = {
      ...this.props,
      ...datos,
      zonaId,
      estado: this.props.saldoPendiente > 0 ? 'pendiente_cartera' : 'activa',
      fechaRetiro: null,
      cuentaPago,
      autorizacionDatosEn: autorizadoEn,
    };
  }

  get snapshot(): Readonly<AsesoraProps> {
    return { ...this.props };
  }
  get codigo() {
    return this.props.codigo;
  }
  get estado() {
    return this.props.estado;
  }
  get categoria() {
    return this.props.categoria;
  }
}
