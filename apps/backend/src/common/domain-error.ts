/**
 * Error de negocio. El dominio no conoce HTTP: declara una categoría y un código estable;
 * el filtro global (http-exception.filter.ts) traduce la categoría a un código de estado.
 */
export type DomainErrorKind = 'invalid' | 'forbidden' | 'not_found' | 'conflict';

export interface FieldError {
  campo: string;
  mensaje: string;
}

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;
  /** Código estable para el cliente, por ejemplo ZONA_NO_AUTORIZADA. */
  abstract readonly code: string;
  readonly campos: FieldError[] = [];

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
