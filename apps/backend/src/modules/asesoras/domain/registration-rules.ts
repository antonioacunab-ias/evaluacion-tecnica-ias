import type { FieldError } from '../../../common/domain-error';

export const DOCUMENT_TYPES = ['CC', 'CE', 'PPT'] as const;
export const BANKS = ['BANCOLOMBIA', 'DAVIVIENDA', 'BOGOTA', 'BBVA'] as const;
export const ACCOUNT_TYPES = ['AHORROS', 'CORRIENTE'] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Cuenta de pago (campos del contrato). */
export interface PaymentAccount {
  banco: (typeof BANKS)[number];
  tipo: (typeof ACCOUNT_TYPES)[number];
  numero: string;
}

/** Cuerpo de la inscripción tal como llega (campos del contrato; sin confiar en el cliente). */
export interface RegistrationRequest {
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  celular: string;
  correo?: string;
  zonaId: string;
  cuentaPago: { banco: string; tipo: string; numero: string };
  autorizaTratamientoDatos: unknown;
}

/** Dígitos permitidos por tipo de documento (glosario del enunciado). */
const DOCUMENT_LENGTH: Record<DocumentType, [number, number]> = {
  CC: [6, 10],
  CE: [6, 7],
  PPT: [7, 8],
};
const DIGITS_ONLY = /^\d+$/;
const COLOMBIAN_MOBILE = /^3\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MINIMUM_AGE = 18;

/** Fecha de hoy en Colombia (YYYY-MM-DD). Una inscripción de noche no debe "cambiar de día" por UTC. */
export function todayInColombia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
}

/** ¿Cumplió 18 años en la fecha dada? Compara fechas de calendario, sin horas. */
export function isAdult(birthDate: string, today: string): boolean {
  const [year, month, day] = birthDate.split('-').map(Number);
  const turns18 = `${year + MINIMUM_AGE}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return turns18 <= today;
}

function isValidDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Reglas de inscripción (secciones 2 y 4 del enunciado). Devuelve TODOS los errores a la vez
 * para que el formulario los muestre junto a cada campo. El servidor es la autoridad:
 * el cliente aplica las mismas reglas solo para dar retroalimentación inmediata.
 */
export function validateRegistration(request: RegistrationRequest, today: string): FieldError[] {
  const errors: FieldError[] = [];
  const addError = (campo: string, mensaje: string) => errors.push({ campo, mensaje });

  const type = request.tipoDocumento as DocumentType;
  if (!DOCUMENT_TYPES.includes(type)) {
    addError('tipoDocumento', 'El tipo de documento debe ser CC, CE o PPT');
  } else {
    const [min, max] = DOCUMENT_LENGTH[type];
    const number = request.numeroDocumento;
    if (!DIGITS_ONLY.test(number) || number.length < min || number.length > max) {
      addError(
        'numeroDocumento',
        min === max - 1
          ? `Para ${type} debe tener ${min} o ${max} dígitos`
          : `Para ${type} debe tener de ${min} a ${max} dígitos`,
      );
    }
  }

  if (!request.nombres.trim()) addError('nombres', 'Los nombres son obligatorios');
  if (!request.apellidos.trim()) addError('apellidos', 'Los apellidos son obligatorios');

  if (!isValidDate(request.fechaNacimiento)) {
    addError('fechaNacimiento', 'La fecha de nacimiento no es válida (AAAA-MM-DD)');
  } else if (!isAdult(request.fechaNacimiento, today)) {
    addError('fechaNacimiento', 'Debe ser mayor de 18 años en la fecha de inscripción');
  }

  if (!COLOMBIAN_MOBILE.test(request.celular)) {
    addError('celular', 'El celular debe ser colombiano: 10 dígitos que empiezan por 3');
  }
  if (
    request.correo !== undefined &&
    request.correo !== '' &&
    !EMAIL_PATTERN.test(request.correo)
  ) {
    addError('correo', 'El correo no es válido');
  }

  const account = request.cuentaPago;
  if (!BANKS.includes(account.banco as PaymentAccount['banco']))
    addError('cuentaPago.banco', 'Banco no válido');
  if (!ACCOUNT_TYPES.includes(account.tipo as PaymentAccount['tipo']))
    addError('cuentaPago.tipo', 'Tipo de cuenta no válido');
  if (!/^\d{10,16}$/.test(account.numero))
    addError('cuentaPago.numero', 'El número de cuenta debe tener de 10 a 16 dígitos');

  // Ley 1581 de 2012: la autorización debe ser una acción expresa (true literal, no "truthy").
  if (request.autorizaTratamientoDatos !== true) {
    addError(
      'autorizaTratamientoDatos',
      'Se requiere la autorización expresa de tratamiento de datos',
    );
  }
  return errors;
}
