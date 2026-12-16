import { DomainError, FieldError } from '../../../common/domain-error';

/** 400: los datos de la inscripción no cumplen los requisitos. Lleva el detalle por campo. */
export class InvalidRegistration extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'DATOS_INVALIDOS';
  override readonly campos: FieldError[];

  constructor(campos: FieldError[]) {
    super('La inscripción tiene datos inválidos');
    this.campos = campos;
  }
}

/** 409: la persona ya tiene una vinculación activa o pendiente de cartera. */
export class ActiveMembershipExists extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'VINCULACION_VIGENTE';

  constructor() {
    super('La persona ya tiene una vinculación activa o pendiente de cartera');
  }
}
