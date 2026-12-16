import { ActiveMembershipExists } from './asesora.errors';
import type { PaymentAccount, DocumentType } from './registration-rules';

export type AsesoraStatus = 'activa' | 'pendiente_cartera' | 'retirada';
export type Category = 'Bronce' | 'Plata' | 'Oro';

export interface PersonalData {
  tipoDocumento: DocumentType;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  celular: string;
  correo?: string;
}

interface AsesoraProps extends PersonalData {
  /** null hasta que la base asigne el código en la primera inscripción. */
  codigo: string | null;
  zonaId: string;
  estado: AsesoraStatus;
  categoria: Category;
  saldoPendiente: number;
  fechaRetiro: string | null;
  cuentaPago: PaymentAccount | null;
  autorizacionDatosEn: Date | null;
}

/** Entidad Asesora: protege las reglas de inscripción y reingreso. */
export class Asesora {
  private constructor(private props: AsesoraProps) {}

  /** Primera inscripción: código nuevo (lo asigna la base), categoría Bronce, estado activa. */
  static register(
    data: PersonalData,
    zonaId: string,
    paymentAccount: PaymentAccount,
    authorizedAt: Date,
  ): Asesora {
    return new Asesora({
      ...data,
      codigo: null,
      zonaId,
      estado: 'activa',
      categoria: 'Bronce',
      saldoPendiente: 0,
      fechaRetiro: null,
      cuentaPago: paymentAccount,
      autorizacionDatosEn: authorizedAt,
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
  rejoin(
    data: PersonalData,
    zonaId: string,
    paymentAccount: PaymentAccount,
    authorizedAt: Date,
  ): void {
    if (this.props.estado !== 'retirada') throw new ActiveMembershipExists();
    this.props = {
      ...this.props,
      ...data,
      zonaId,
      estado: this.props.saldoPendiente > 0 ? 'pendiente_cartera' : 'activa',
      fechaRetiro: null,
      cuentaPago: paymentAccount,
      autorizacionDatosEn: authorizedAt,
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
