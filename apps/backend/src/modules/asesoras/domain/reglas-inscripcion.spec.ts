import {
  esMayorDeEdad,
  hoyEnColombia,
  SolicitudInscripcion,
  validarSolicitud,
} from './reglas-inscripcion';

const HOY = '2026-12-15';

/** Luz Marina (semilla) como base válida; cada prueba cambia solo lo que le interesa. */
function solicitud(cambios: Partial<SolicitudInscripcion> = {}): SolicitudInscripcion {
  return {
    tipoDocumento: 'CC',
    numeroDocumento: '43912876',
    nombres: 'Luz Marina',
    apellidos: 'Restrepo Gil',
    fechaNacimiento: '1979-03-14',
    celular: '3104521876',
    zonaId: '052',
    cuentaPago: { banco: 'BANCOLOMBIA', tipo: 'AHORROS', numero: '1234567890' },
    autorizaTratamientoDatos: true,
    ...cambios,
  };
}
const campos = (s: SolicitudInscripcion) => validarSolicitud(s, HOY).map((e) => e.campo);

describe('validarSolicitud', () => {
  it('acepta a las personas de la semilla (CC, CE y PPT)', () => {
    expect(campos(solicitud())).toEqual([]);
    expect(campos(solicitud({ numeroDocumento: '1036654321' }))).toEqual([]); // Yesenia: CC de 10
    expect(campos(solicitud({ tipoDocumento: 'CE', numeroDocumento: '512398' }))).toEqual([]); // Daniela
    expect(campos(solicitud({ tipoDocumento: 'PPT', numeroDocumento: '6012345' }))).toEqual([]); // Rosmary
  });

  it.each([
    ['CC', '12345'], // 5 dígitos
    ['CC', '12345678901'], // 11 dígitos
    ['CE', '12345678'], // CE de 8
    ['PPT', '123456'], // PPT de 6
    ['PPT', '123456789'], // PPT de 9
    ['CC', '43.912.876'], // con puntos
  ])('rechaza el documento %s %s', (tipoDocumento, numeroDocumento) => {
    expect(campos(solicitud({ tipoDocumento, numeroDocumento }))).toEqual(['numeroDocumento']);
  });

  it('rechaza un tipo de documento desconocido', () => {
    expect(campos(solicitud({ tipoDocumento: 'TI' }))).toEqual(['tipoDocumento']);
  });

  it('exige mayoría de edad en la fecha de inscripción (borde: cumple 18 hoy sí, mañana no)', () => {
    expect(campos(solicitud({ fechaNacimiento: '2008-12-15' }))).toEqual([]);
    expect(campos(solicitud({ fechaNacimiento: '2008-12-16' }))).toEqual(['fechaNacimiento']);
    expect(campos(solicitud({ fechaNacimiento: '2026-02-30' }))).toEqual(['fechaNacimiento']);
    expect(campos(solicitud({ fechaNacimiento: '2026-13-45' }))).toEqual(['fechaNacimiento']);
    expect(campos(solicitud({ fechaNacimiento: '14/03/1979' }))).toEqual(['fechaNacimiento']);
  });

  it.each(['2104521876', '310452187', '31045218760', '+573104521876'])(
    'rechaza el celular %s',
    (celular) => {
      expect(campos(solicitud({ celular }))).toEqual(['celular']);
    },
  );

  it('el correo es opcional, pero si viene debe ser válido', () => {
    expect(campos(solicitud({ correo: '' }))).toEqual([]);
    expect(campos(solicitud({ correo: 'luz@correo.co' }))).toEqual([]);
    expect(campos(solicitud({ correo: 'no-es-correo' }))).toEqual(['correo']);
  });

  it('valida banco, tipo y número de la cuenta (10 a 16 dígitos)', () => {
    expect(
      campos(
        solicitud({ cuentaPago: { banco: 'BBVA', tipo: 'CORRIENTE', numero: '1234567890123456' } }),
      ),
    ).toEqual([]);
    expect(
      campos(solicitud({ cuentaPago: { banco: 'NEQUI', tipo: 'CDT', numero: '123456789' } })),
    ).toEqual(['cuentaPago.banco', 'cuentaPago.tipo', 'cuentaPago.numero']);
  });

  it('exige autorización expresa: solo true literal', () => {
    expect(campos(solicitud({ autorizaTratamientoDatos: false }))).toEqual([
      'autorizaTratamientoDatos',
    ]);
    expect(campos(solicitud({ autorizaTratamientoDatos: 'true' }))).toEqual([
      'autorizaTratamientoDatos',
    ]);
  });

  it('devuelve todos los errores a la vez y exige nombres y apellidos', () => {
    expect(campos(solicitud({ nombres: ' ', apellidos: '', celular: '1' }))).toEqual([
      'nombres',
      'apellidos',
      'celular',
    ]);
  });
});

describe('fechas', () => {
  it('hoyEnColombia usa la zona horaria de Bogotá (23:30 del 15 sigue siendo 15, aunque en UTC sea 16)', () => {
    expect(hoyEnColombia(new Date('2026-12-16T04:30:00Z'))).toBe('2026-12-15');
    expect(hoyEnColombia()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('esMayorDeEdad maneja el 29 de febrero', () => {
    expect(esMayorDeEdad('2008-02-29', '2026-02-28')).toBe(false);
    expect(esMayorDeEdad('2008-02-29', '2026-03-01')).toBe(true);
  });
});
