import { ZonaNoAutorizada } from '../../../common/gerente/zona-no-autorizada.error';
import { Asesora } from '../domain/asesora';
import { InscripcionInvalida, VinculacionVigente } from '../domain/asesora.errors';
import type { SolicitudInscripcion } from '../domain/reglas-inscripcion';
import { InMemoryAsesoraRepository } from '../infrastructure/in-memory-asesora.repository';
import { InscribirAsesoraUseCase } from './inscribir-asesora.use-case';

const gerente052 = { usuario: 'gerente052', zonaId: '052' };
const ahora = new Date('2026-12-15T15:00:00Z');
const solicitud = (cambios: Partial<SolicitudInscripcion> = {}): SolicitudInscripcion => ({
  tipoDocumento: 'CC',
  numeroDocumento: '1017654321',
  nombres: ' Sara ',
  apellidos: 'Mejía Toro',
  fechaNacimiento: '1995-06-10',
  celular: '3001234567',
  correo: '',
  zonaId: '052',
  cuentaPago: { banco: 'BANCOLOMBIA', tipo: 'AHORROS', numero: '12345678901' },
  autorizaTratamientoDatos: true,
  ...cambios,
});

function retiradaConSaldo() {
  return Asesora.restore({
    codigo: 'A-0069911',
    tipoDocumento: 'CC',
    numeroDocumento: '21456789',
    nombres: 'María Eugenia',
    apellidos: 'Zapata Úsuga',
    fechaNacimiento: '1968-05-30',
    celular: '3005561234',
    zonaId: '117',
    estado: 'retirada',
    categoria: 'Plata',
    saldoPendiente: 184500,
    fechaRetiro: '2024-02-09',
    cuentaPago: null,
    autorizacionDatosEn: null,
  });
}

describe('InscribirAsesoraUseCase', () => {
  let repo: InMemoryAsesoraRepository;
  let useCase: InscribirAsesoraUseCase;

  beforeEach(() => {
    repo = new InMemoryAsesoraRepository([retiradaConSaldo()]);
    useCase = new InscribirAsesoraUseCase(repo);
  });

  it('inscribe una persona nueva con código asignado y datos normalizados', async () => {
    const resultado = await useCase.execute(solicitud(), gerente052, ahora);
    expect(resultado).toEqual({ codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' });
    expect(repo.obtener('A-0090019')?.snapshot).toMatchObject({
      nombres: 'Sara',
      correo: undefined,
      autorizacionDatosEn: ahora,
    });
  });

  it('verifica la zona ANTES que los datos (403 aunque los datos sean inválidos)', async () => {
    await expect(
      useCase.execute(solicitud({ zonaId: '117', celular: '1' }), gerente052, ahora),
    ).rejects.toThrow(ZonaNoAutorizada);
  });

  it('datos inválidos → InscripcionInvalida con los campos', async () => {
    await expect(useCase.execute(solicitud({ celular: '1' }), gerente052, ahora)).rejects.toThrow(
      InscripcionInvalida,
    );
  });

  it('reingreso: conserva código y categoría y pasa a la zona de la gerente', async () => {
    const resultado = await useCase.execute(
      solicitud({ numeroDocumento: '21456789' }),
      gerente052,
      ahora,
    );
    expect(resultado).toEqual({
      codigo: 'A-0069911',
      estado: 'pendiente_cartera',
      categoria: 'Plata',
    });
    expect(repo.obtener('A-0069911')?.snapshot.zonaId).toBe('052');
  });

  it('una persona con vinculación vigente no se vuelve a inscribir', async () => {
    await useCase.execute(solicitud(), gerente052, ahora);
    await expect(useCase.execute(solicitud(), gerente052, ahora)).rejects.toThrow(
      VinculacionVigente,
    );
  });

  it('usa la fecha actual por defecto', async () => {
    await expect(useCase.execute(solicitud(), gerente052)).resolves.toMatchObject({
      estado: 'activa',
    });
  });
});
