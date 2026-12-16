import { ForbiddenZone } from '../../../common/gerente/forbidden-zone.error';
import { Asesora, AsesoraStatus } from '../domain/asesora';
import { InMemoryAsesoraRepository } from '../infrastructure/in-memory-asesora.repository';
import { ListAsesorasUseCase } from './list-asesoras.use-case';

const asesora = (codigo: string, apellidos: string, estado: AsesoraStatus, zonaId = '117') =>
  Asesora.restore({
    codigo,
    tipoDocumento: 'CC',
    numeroDocumento: codigo,
    nombres: 'Ana',
    apellidos,
    fechaNacimiento: '1990-01-01',
    celular: '3226670098',
    zonaId,
    estado,
    categoria: 'Bronce',
    saldoPendiente: 0,
    fechaRetiro: null,
    cuentaPago: null,
    autorizacionDatosEn: null,
  });

describe('ListAsesorasUseCase', () => {
  const repo = new InMemoryAsesoraRepository([
    asesora('A-1', 'Zapata', 'activa'),
    asesora('A-2', 'Arango', 'pendiente_cartera'),
    asesora('A-3', 'Muñoz', 'retirada'),
    asesora('A-4', 'Bedoya', 'activa', '052'),
  ]);
  const useCase = new ListAsesorasUseCase(repo);
  const gerente117 = { username: 'gerente117', zonaId: '117' };

  it('lista solo los estados pedidos de la zona, ordenados por apellidos y con el celular enmascarado', async () => {
    const page = await useCase.execute('117', gerente117, {
      estados: ['activa', 'pendiente_cartera'],
      pagina: 1,
      tamano: 50,
    });
    expect(page).toEqual({
      items: [
        {
          codigo: 'A-2',
          nombreCompleto: 'Ana Arango',
          celular: '•••••••098',
          estado: 'pendiente_cartera',
          categoria: 'Bronce',
        },
        {
          codigo: 'A-1',
          nombreCompleto: 'Ana Zapata',
          celular: '•••••••098',
          estado: 'activa',
          categoria: 'Bronce',
        },
      ],
      pagina: 1,
      tamano: 50,
      total: 2,
    });
  });

  it('pagina con pagina y tamano', async () => {
    const page = await useCase.execute('117', gerente117, {
      estados: ['activa', 'pendiente_cartera'],
      pagina: 2,
      tamano: 1,
    });
    expect(page.items.map((i) => i.codigo)).toEqual(['A-1']);
    expect(page.total).toBe(2);
  });

  it('una gerente no puede listar otra zona (403)', async () => {
    await expect(
      useCase.execute('052', gerente117, { estados: ['activa'], pagina: 1, tamano: 50 }),
    ).rejects.toThrow(ForbiddenZone);
  });
});
