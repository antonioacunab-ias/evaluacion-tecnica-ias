import { DomainError } from '../domain-error';

/** 403: la gerente solo consulta e inscribe asesoras en su propia zona. */
export class ZonaNoAutorizada extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'ZONA_NO_AUTORIZADA';

  constructor() {
    super('La zona no es la de la gerente');
  }
}
