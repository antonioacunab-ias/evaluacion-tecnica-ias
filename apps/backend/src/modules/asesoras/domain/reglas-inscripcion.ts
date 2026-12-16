import type { FieldError } from '../../../common/domain-error';

export const TIPOS_DOCUMENTO = ['CC', 'CE', 'PPT'] as const;
export const BANCOS = ['BANCOLOMBIA', 'DAVIVIENDA', 'BOGOTA', 'BBVA'] as const;
export const TIPOS_CUENTA = ['AHORROS', 'CORRIENTE'] as const;

export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export interface CuentaPago {
  banco: (typeof BANCOS)[number];
  tipo: (typeof TIPOS_CUENTA)[number];
  numero: string;
}

/** Datos de una inscripción tal como llegan (sin confiar en el cliente). */
export interface SolicitudInscripcion {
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
const LONGITUD_DOCUMENTO: Record<TipoDocumento, [number, number]> = {
  CC: [6, 10],
  CE: [6, 7],
  PPT: [7, 8],
};
const SOLO_DIGITOS = /^\d+$/;
const CELULAR_COLOMBIA = /^3\d{9}$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const EDAD_MINIMA = 18;

/** Fecha de hoy en Colombia (YYYY-MM-DD). Una inscripción de noche no debe "cambiar de día" por UTC. */
export function hoyEnColombia(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(ahora);
}

/** ¿Cumplió 18 años en la fecha dada? Compara fechas de calendario, sin horas. */
export function esMayorDeEdad(fechaNacimiento: string, hoy: string): boolean {
  const [anio, mes, dia] = fechaNacimiento.split('-').map(Number);
  const cumple18 = `${anio + EDAD_MINIMA}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  return cumple18 <= hoy;
}

function esFechaValida(valor: string): boolean {
  if (!FECHA_ISO.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

/**
 * Reglas de inscripción (secciones 2 y 4 del enunciado). Devuelve TODOS los errores a la vez
 * para que el formulario los muestre junto a cada campo. El servidor es la autoridad:
 * el cliente aplica las mismas reglas solo para dar retroalimentación inmediata.
 */
export function validarSolicitud(solicitud: SolicitudInscripcion, hoy: string): FieldError[] {
  const errores: FieldError[] = [];
  const error = (campo: string, mensaje: string) => errores.push({ campo, mensaje });

  const tipo = solicitud.tipoDocumento as TipoDocumento;
  if (!TIPOS_DOCUMENTO.includes(tipo)) {
    error('tipoDocumento', 'El tipo de documento debe ser CC, CE o PPT');
  } else {
    const [min, max] = LONGITUD_DOCUMENTO[tipo];
    const numero = solicitud.numeroDocumento;
    if (!SOLO_DIGITOS.test(numero) || numero.length < min || numero.length > max) {
      error(
        'numeroDocumento',
        min === max - 1
          ? `Para ${tipo} debe tener ${min} o ${max} dígitos`
          : `Para ${tipo} debe tener de ${min} a ${max} dígitos`,
      );
    }
  }

  if (!solicitud.nombres.trim()) error('nombres', 'Los nombres son obligatorios');
  if (!solicitud.apellidos.trim()) error('apellidos', 'Los apellidos son obligatorios');

  if (!esFechaValida(solicitud.fechaNacimiento)) {
    error('fechaNacimiento', 'La fecha de nacimiento no es válida (AAAA-MM-DD)');
  } else if (!esMayorDeEdad(solicitud.fechaNacimiento, hoy)) {
    error('fechaNacimiento', 'Debe ser mayor de 18 años en la fecha de inscripción');
  }

  if (!CELULAR_COLOMBIA.test(solicitud.celular)) {
    error('celular', 'El celular debe ser colombiano: 10 dígitos que empiezan por 3');
  }
  if (solicitud.correo !== undefined && solicitud.correo !== '' && !CORREO.test(solicitud.correo)) {
    error('correo', 'El correo no es válido');
  }

  const cuenta = solicitud.cuentaPago;
  if (!BANCOS.includes(cuenta.banco as CuentaPago['banco']))
    error('cuentaPago.banco', 'Banco no válido');
  if (!TIPOS_CUENTA.includes(cuenta.tipo as CuentaPago['tipo']))
    error('cuentaPago.tipo', 'Tipo de cuenta no válido');
  if (!/^\d{10,16}$/.test(cuenta.numero))
    error('cuentaPago.numero', 'El número de cuenta debe tener de 10 a 16 dígitos');

  // Ley 1581 de 2012: la autorización debe ser una acción expresa (true literal, no "truthy").
  if (solicitud.autorizaTratamientoDatos !== true) {
    error(
      'autorizaTratamientoDatos',
      'Se requiere la autorización expresa de tratamiento de datos',
    );
  }
  return errores;
}
