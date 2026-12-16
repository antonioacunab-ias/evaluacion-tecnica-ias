/**
 * Mismas reglas de inscripción que el servidor (apps/backend/.../registration-rules.ts), para dar
 * retroalimentación inmediata. El servidor sigue siendo la autoridad: si algo difiere, su respuesta
 * 400 se muestra igual junto a cada campo. (No hay paquete compartido: backend CJS, frontend ESM.)
 */
export const DOCUMENT_TYPES = ['CC', 'CE', 'PPT'] as const;
export const BANKS = ['BANCOLOMBIA', 'DAVIVIENDA', 'BOGOTA', 'BBVA'] as const;
export const ACCOUNT_TYPES = ['AHORROS', 'CORRIENTE'] as const;

export interface RegistrationForm {
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  celular: string;
  correo: string;
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  autorizaTratamientoDatos: boolean;
}

export const EMPTY_FORM: RegistrationForm = {
  tipoDocumento: 'CC',
  numeroDocumento: '',
  nombres: '',
  apellidos: '',
  fechaNacimiento: '',
  celular: '',
  correo: '',
  banco: '',
  tipoCuenta: '',
  numeroCuenta: '',
  autorizaTratamientoDatos: false,
};

const DOCUMENT_LENGTH: Record<string, [number, number]> = { CC: [6, 10], CE: [6, 7], PPT: [7, 8] };

export function todayInColombia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
}

function isAdult(birthDate: string, today: string): boolean {
  const [year, month, day] = birthDate.split('-').map(Number);
  return (
    `${(year ?? 0) + 18}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` <= today
  );
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Errores por campo del formulario (nombres de campo del formulario, no del contrato). */
export type FormErrors = Partial<Record<keyof RegistrationForm, string>>;

export function validateForm(raw: RegistrationForm, today = todayInColombia()): FormErrors {
  // Se valida lo mismo que se envía (valores recortados), igual que el servidor.
  const form = {
    ...raw,
    numeroDocumento: raw.numeroDocumento.trim(),
    celular: raw.celular.trim(),
    correo: raw.correo.trim(),
    numeroCuenta: raw.numeroCuenta.trim(),
  };
  const errors: FormErrors = {};
  const range = DOCUMENT_LENGTH[form.tipoDocumento];
  if (!range) errors.tipoDocumento = 'El tipo de documento debe ser CC, CE o PPT';
  else if (
    !/^\d+$/.test(form.numeroDocumento) ||
    form.numeroDocumento.length < range[0] ||
    form.numeroDocumento.length > range[1]
  ) {
    errors.numeroDocumento =
      range[0] === range[1] - 1
        ? `Para ${form.tipoDocumento} debe tener ${range[0]} o ${range[1]} dígitos`
        : `Para ${form.tipoDocumento} debe tener de ${range[0]} a ${range[1]} dígitos`;
  }
  if (!form.nombres.trim()) errors.nombres = 'Los nombres son obligatorios';
  if (!form.apellidos.trim()) errors.apellidos = 'Los apellidos son obligatorios';
  if (!isValidDate(form.fechaNacimiento))
    errors.fechaNacimiento = 'La fecha de nacimiento no es válida (AAAA-MM-DD)';
  else if (!isAdult(form.fechaNacimiento, today))
    errors.fechaNacimiento = 'Debe ser mayor de 18 años en la fecha de inscripción';
  if (!/^3\d{9}$/.test(form.celular))
    errors.celular = 'El celular debe ser colombiano: 10 dígitos que empiezan por 3';
  if (form.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.correo))
    errors.correo = 'El correo no es válido';
  if (!(BANKS as readonly string[]).includes(form.banco)) errors.banco = 'Selecciona el banco';
  if (!(ACCOUNT_TYPES as readonly string[]).includes(form.tipoCuenta))
    errors.tipoCuenta = 'Selecciona el tipo de cuenta';
  if (!/^\d{10,16}$/.test(form.numeroCuenta))
    errors.numeroCuenta = 'El número de cuenta debe tener de 10 a 16 dígitos';
  if (form.autorizaTratamientoDatos !== true)
    errors.autorizaTratamientoDatos = 'Se requiere la autorización expresa de tratamiento de datos';
  return errors;
}

/** Del formulario al cuerpo del contrato POST /api/v1/asesoras. */
export function toRequestBody(form: RegistrationForm, zonaId: string) {
  return {
    tipoDocumento: form.tipoDocumento,
    numeroDocumento: form.numeroDocumento.trim(),
    nombres: form.nombres.trim(),
    apellidos: form.apellidos.trim(),
    fechaNacimiento: form.fechaNacimiento,
    celular: form.celular.trim(),
    ...(form.correo.trim() ? { correo: form.correo.trim() } : {}),
    zonaId,
    cuentaPago: { banco: form.banco, tipo: form.tipoCuenta, numero: form.numeroCuenta.trim() },
    autorizaTratamientoDatos: form.autorizaTratamientoDatos,
  };
}

/** Del nombre de campo del contrato (errores 400 del servidor) al campo del formulario. */
export const SERVER_FIELD: Record<string, keyof RegistrationForm> = {
  tipoDocumento: 'tipoDocumento',
  numeroDocumento: 'numeroDocumento',
  nombres: 'nombres',
  apellidos: 'apellidos',
  fechaNacimiento: 'fechaNacimiento',
  celular: 'celular',
  correo: 'correo',
  'cuentaPago.banco': 'banco',
  'cuentaPago.tipo': 'tipoCuenta',
  'cuentaPago.numero': 'numeroCuenta',
  autorizaTratamientoDatos: 'autorizaTratamientoDatos',
};
