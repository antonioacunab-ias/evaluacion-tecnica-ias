import { createTestApp, resetData, TestApp } from './support/test-app';

describe('GET /api/v1/zonas/:zonaId/asesoras (e2e)', () => {
  let t: TestApp;
  const get = (url: string, gerente = 'gerente117') => t.http().get(url).set('X-Gerente', gerente);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => resetData(t));
  afterAll(() => t.app.close());

  it('por defecto lista activas y en pendiente de cartera (no retiradas) con los campos del contrato', async () => {
    const res = await get('/api/v1/zonas/117/asesoras').expect(200);
    expect(res.body).toEqual({
      items: [
        {
          codigo: 'A-0090017',
          nombreCompleto: 'Daniela Pérez Linares',
          celular: '•••••••098',
          estado: 'activa',
          categoria: 'Bronce',
        },
      ],
      pagina: 1,
      tamano: 50,
      total: 1,
    });
  });

  it('nunca devuelve documento, cuenta ni saldo', async () => {
    const res = await get(
      '/api/v1/zonas/117/asesoras?estado=activa,pendiente_cartera,retirada',
    ).expect(200);
    const texto = JSON.stringify(res.body);
    for (const prohibido of [
      '21456789',
      'numeroDocumento',
      'cuentaPago',
      'saldoPendiente',
      '184500',
    ]) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it('una gerente no puede listar otra zona (403)', async () => {
    const res = await get('/api/v1/zonas/052/asesoras').expect(403);
    expect(res.body.error).toBe('ZONA_NO_AUTORIZADA');
  });

  it.each(['?pagina=0', '?tamano=101', '?tamano=abc', '?estado=borrada', '?estado='])(
    'parámetros inválidos %s → 400',
    async (q) => {
      const res = await get(`/api/v1/zonas/117/asesoras${q}`).expect(400);
      expect(res.body.error).toBe('DATOS_INVALIDOS');
    },
  );

  it('sin gerente → 401', async () => {
    await t.http().get('/api/v1/zonas/117/asesoras').expect(401);
  });
});
