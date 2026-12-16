import { describe, expect, it } from 'vitest';
import {
  EMPTY_FORM,
  type RegistrationForm,
  toRequestBody,
  todayInColombia,
  validateForm,
} from './registration-schema';

const HOY = '2026-12-15';
/** Mismos casos que las pruebas del servidor: base válida (Luz Marina) y un cambio por prueba. */
const form = (changes: Partial<RegistrationForm> = {}): RegistrationForm => ({
  ...EMPTY_FORM,
  numeroDocumento: '43912876',
  nombres: 'Luz Marina',
  apellidos: 'Restrepo Gil',
  fechaNacimiento: '1979-03-14',
  celular: '3104521876',
  banco: 'BANCOLOMBIA',
  tipoCuenta: 'AHORROS',
  numeroCuenta: '1234567890',
  autorizaTratamientoDatos: true,
  ...changes,
});
const fields = (f: RegistrationForm) => Object.keys(validateForm(f, HOY));

describe('validateForm (mismas reglas que el servidor)', () => {
  it('acepta CC, CE y PPT de la semilla', () => {
    expect(fields(form())).toEqual([]);
    expect(fields(form({ tipoDocumento: 'CE', numeroDocumento: '512398' }))).toEqual([]);
    expect(fields(form({ tipoDocumento: 'PPT', numeroDocumento: '6012345' }))).toEqual([]);
  });

  it.each([
    ['CC', '12345'],
    ['CC', '12345678901'],
    ['CE', '12345678'],
    ['PPT', '123456'],
  ])('rechaza el documento %s %s', (tipoDocumento, numeroDocumento) => {
    expect(fields(form({ tipoDocumento, numeroDocumento }))).toEqual(['numeroDocumento']);
  });

  it('mayoría de edad en la fecha de Colombia (borde: hoy sí, mañana no)', () => {
    expect(fields(form({ fechaNacimiento: '2008-12-15' }))).toEqual([]);
    expect(fields(form({ fechaNacimiento: '2008-12-16' }))).toEqual(['fechaNacimiento']);
    expect(fields(form({ fechaNacimiento: '2026-02-30' }))).toEqual(['fechaNacimiento']); // igual que el servidor
    expect(todayInColombia(new Date('2026-12-16T04:30:00Z'))).toBe('2026-12-15');
  });

  it('celular, correo opcional, cuenta y autorización expresa', () => {
    expect(fields(form({ celular: '2104521876' }))).toEqual(['celular']);
    expect(fields(form({ correo: 'mal' }))).toEqual(['correo']);
    expect(fields(form({ correo: ' luz@correo.co ', numeroDocumento: ' 43912876 ' }))).toEqual([]); // se valida lo que se envía
    expect(fields(form({ banco: '', tipoCuenta: '', numeroCuenta: '123' }))).toEqual([
      'banco',
      'tipoCuenta',
      'numeroCuenta',
    ]);
    expect(fields(form({ autorizaTratamientoDatos: false }))).toEqual(['autorizaTratamientoDatos']);
  });

  it('arma el cuerpo del contrato (sin correo si está vacío)', () => {
    expect(toRequestBody(form({ nombres: ' Luz ' }), '052')).toEqual({
      tipoDocumento: 'CC',
      numeroDocumento: '43912876',
      nombres: 'Luz',
      apellidos: 'Restrepo Gil',
      fechaNacimiento: '1979-03-14',
      celular: '3104521876',
      zonaId: '052',
      cuentaPago: { banco: 'BANCOLOMBIA', tipo: 'AHORROS', numero: '1234567890' },
      autorizaTratamientoDatos: true,
    });
  });
});
