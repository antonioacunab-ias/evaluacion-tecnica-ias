import { Asesora, PersonalData } from './asesora';
import { InvalidRegistration, ActiveMembershipExists } from './asesora.errors';

const account = { banco: 'BANCOLOMBIA' as const, tipo: 'AHORROS' as const, numero: '1234567890' };
const now = new Date('2026-12-15T15:00:00Z');
const personalData = (changes: Partial<PersonalData> = {}): PersonalData => ({
  tipoDocumento: 'CC',
  numeroDocumento: '21456789',
  nombres: 'María Eugenia',
  apellidos: 'Zapata Úsuga',
  fechaNacimiento: '1968-05-30',
  celular: '3005561234',
  ...changes,
});

function withdrawn(
  codigo: string,
  categoria: 'Bronce' | 'Plata',
  saldoPendiente: number,
  zonaId: string,
) {
  return Asesora.restore({
    ...personalData(),
    codigo,
    zonaId,
    estado: 'retirada',
    categoria,
    saldoPendiente,
    fechaRetiro: '2024-02-09',
    cuentaPago: null,
    autorizacionDatosEn: null,
  });
}

describe('Asesora', () => {
  it('una inscripción nueva queda activa, en Bronce, sin código (lo asigna la base) y con la autorización fechada', () => {
    const asesora = Asesora.register(personalData(), '052', account, now);
    expect(asesora.snapshot).toMatchObject({
      codigo: null,
      estado: 'activa',
      categoria: 'Bronce',
      zonaId: '052',
    });
    expect(asesora.snapshot.autorizacionDatosEn).toBe(now);
    expect([asesora.codigo, asesora.estado, asesora.categoria]).toEqual([null, 'activa', 'Bronce']);
  });

  it('InvalidRegistration lleva el detalle por campo para el formato de error del contrato', () => {
    const error = new InvalidRegistration([{ campo: 'celular', mensaje: 'x' }]);
    expect(error).toMatchObject({
      kind: 'invalid',
      code: 'DATOS_INVALIDOS',
      campos: [{ campo: 'celular', mensaje: 'x' }],
    });
  });

  it('reingreso con saldo (María Eugenia): conserva código y categoría, cambia de zona y queda en pendiente_cartera', () => {
    const asesora = withdrawn('A-0069911', 'Plata', 184500, '117');
    asesora.rejoin(personalData({ celular: '3011112233' }), '052', account, now);
    expect(asesora.snapshot).toMatchObject({
      codigo: 'A-0069911',
      categoria: 'Plata',
      estado: 'pendiente_cartera',
      saldoPendiente: 184500,
      zonaId: '052',
      celular: '3011112233',
      fechaRetiro: null,
    });
  });

  it('reingreso sin saldo (Yesenia): conserva código y queda activa', () => {
    const asesora = withdrawn('A-0076540', 'Bronce', 0, '052');
    asesora.rejoin(personalData(), '052', account, now);
    expect(asesora.snapshot).toMatchObject({
      codigo: 'A-0076540',
      estado: 'activa',
      categoria: 'Bronce',
    });
  });

  it.each(['activa', 'pendiente_cartera'] as const)(
    'una asesora %s no puede volver a inscribirse (409)',
    (estado) => {
      const asesora = Asesora.restore({
        ...withdrawn('A-0081234', 'Bronce', 0, '052').snapshot,
        estado,
      });
      expect(() => asesora.rejoin(personalData(), '052', account, now)).toThrow(
        ActiveMembershipExists,
      );
    },
  );
});
