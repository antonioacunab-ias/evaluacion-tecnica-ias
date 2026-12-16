import { ForbiddenZone } from '../../../common/gerente/forbidden-zone.error';
import { Asesora } from '../domain/asesora';
import { InvalidRegistration, ActiveMembershipExists } from '../domain/asesora.errors';
import type { RegistrationRequest } from '../domain/registration-rules';
import { InMemoryAsesoraRepository } from '../infrastructure/in-memory-asesora.repository';
import { RegisterAsesoraUseCase } from './register-asesora.use-case';

const gerente052 = { username: 'gerente052', zonaId: '052' };
const now = new Date('2026-12-15T15:00:00Z');
const registration = (changes: Partial<RegistrationRequest> = {}): RegistrationRequest => ({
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
  ...changes,
});

function withdrawnWithBalance() {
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

describe('RegisterAsesoraUseCase', () => {
  let repo: InMemoryAsesoraRepository;
  let useCase: RegisterAsesoraUseCase;

  beforeEach(() => {
    repo = new InMemoryAsesoraRepository([withdrawnWithBalance()]);
    useCase = new RegisterAsesoraUseCase(repo);
  });

  it('inscribe una persona nueva con código asignado y datos normalizados', async () => {
    const resultado = await useCase.execute(registration(), gerente052, now);
    expect(resultado).toEqual({ codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' });
    expect(repo.getByCode('A-0090019')?.snapshot).toMatchObject({
      nombres: 'Sara',
      correo: undefined,
      autorizacionDatosEn: now,
    });
  });

  it('verifica la zona ANTES que los datos (403 aunque los datos sean inválidos)', async () => {
    await expect(
      useCase.execute(registration({ zonaId: '117', celular: '1' }), gerente052, now),
    ).rejects.toThrow(ForbiddenZone);
  });

  it('datos inválidos → InvalidRegistration con los campos', async () => {
    await expect(useCase.execute(registration({ celular: '1' }), gerente052, now)).rejects.toThrow(
      InvalidRegistration,
    );
  });

  it('reingreso: conserva código y categoría y pasa a la zona de la gerente', async () => {
    const resultado = await useCase.execute(
      registration({ numeroDocumento: '21456789' }),
      gerente052,
      now,
    );
    expect(resultado).toEqual({
      codigo: 'A-0069911',
      estado: 'pendiente_cartera',
      categoria: 'Plata',
    });
    expect(repo.getByCode('A-0069911')?.snapshot.zonaId).toBe('052');
  });

  it('una persona con vinculación vigente no se vuelve a inscribir', async () => {
    await useCase.execute(registration(), gerente052, now);
    await expect(useCase.execute(registration(), gerente052, now)).rejects.toThrow(
      ActiveMembershipExists,
    );
  });

  it('usa la fecha actual por defecto', async () => {
    await expect(useCase.execute(registration(), gerente052)).resolves.toMatchObject({
      estado: 'activa',
    });
  });
});
