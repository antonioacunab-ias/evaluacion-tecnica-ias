import { Asesora, DatosPersonales } from './asesora';
import { InscripcionInvalida, VinculacionVigente } from './asesora.errors';

const cuenta = { banco: 'BANCOLOMBIA' as const, tipo: 'AHORROS' as const, numero: '1234567890' };
const ahora = new Date('2026-12-15T15:00:00Z');
const datos = (cambios: Partial<DatosPersonales> = {}): DatosPersonales => ({
  tipoDocumento: 'CC',
  numeroDocumento: '21456789',
  nombres: 'María Eugenia',
  apellidos: 'Zapata Úsuga',
  fechaNacimiento: '1968-05-30',
  celular: '3005561234',
  ...cambios,
});

function retirada(
  codigo: string,
  categoria: 'Bronce' | 'Plata',
  saldoPendiente: number,
  zonaId: string,
) {
  return Asesora.restore({
    ...datos(),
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
    const asesora = Asesora.inscribir(datos(), '052', cuenta, ahora);
    expect(asesora.snapshot).toMatchObject({
      codigo: null,
      estado: 'activa',
      categoria: 'Bronce',
      zonaId: '052',
    });
    expect(asesora.snapshot.autorizacionDatosEn).toBe(ahora);
    expect([asesora.codigo, asesora.estado, asesora.categoria]).toEqual([null, 'activa', 'Bronce']);
  });

  it('InscripcionInvalida lleva el detalle por campo para el formato de error del contrato', () => {
    const error = new InscripcionInvalida([{ campo: 'celular', mensaje: 'x' }]);
    expect(error).toMatchObject({
      kind: 'invalid',
      code: 'DATOS_INVALIDOS',
      campos: [{ campo: 'celular', mensaje: 'x' }],
    });
  });

  it('reingreso con saldo (María Eugenia): conserva código y categoría, cambia de zona y queda en pendiente_cartera', () => {
    const asesora = retirada('A-0069911', 'Plata', 184500, '117');
    asesora.reingresar(datos({ celular: '3011112233' }), '052', cuenta, ahora);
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
    const asesora = retirada('A-0076540', 'Bronce', 0, '052');
    asesora.reingresar(datos(), '052', cuenta, ahora);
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
        ...retirada('A-0081234', 'Bronce', 0, '052').snapshot,
        estado,
      });
      expect(() => asesora.reingresar(datos(), '052', cuenta, ahora)).toThrow(VinculacionVigente);
    },
  );
});
