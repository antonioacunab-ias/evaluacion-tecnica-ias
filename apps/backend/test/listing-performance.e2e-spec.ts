import { seedZone117Volume } from '../src/scripts/seed-zone-117-volume';
import { createTestApp, resetData, TestApp } from './support/test-app';

/**
 * Requisito no funcional (sección 6): con el volumen de la zona 117 (38.912 registros),
 * el listado responde en p95 ≤ 300 ms y con un cuerpo ≤ 100 KB.
 * Se mide el peor caso permitido: tamano=100 (máximo) y páginas al inicio, al medio y al final.
 */
const REQUESTS = 60;

describe('Rendimiento del listado con el volumen de la zona 117 (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await resetData(t);
    await seedZone117Volume(t.prisma, t.protection);
  }, 120_000);
  afterAll(() => t.app.close());

  it('p95 ≤ 300 ms y cuerpo ≤ 100 KB', async () => {
    const pages = [1, 11, 22]; // 2.177 activas + pendientes / 100 por página = 22 páginas
    const durations: number[] = [];
    let maxBytes = 0;

    for (let i = 0; i < REQUESTS; i++) {
      const pagina = pages[i % pages.length];
      const start = performance.now();
      const res = await t
        .http()
        .get(`/api/v1/zonas/117/asesoras?pagina=${pagina}&tamano=100`)
        .set('X-Gerente', 'gerente117')
        .expect(200);
      durations.push(performance.now() - start);
      maxBytes = Math.max(maxBytes, Buffer.byteLength(JSON.stringify(res.body)));
      expect(res.body.total).toBe(2177);
    }

    durations.sort((a, b) => a - b);
    const p95 = durations[Math.ceil(REQUESTS * 0.95) - 1];
    const p50 = durations[Math.ceil(REQUESTS * 0.5) - 1];
    // Se imprime para registrar la medición en INCIDENTE.md.
    console.log(
      `Listado zona 117 (tamano=100, ${REQUESTS} peticiones): p50=${p50.toFixed(1)} ms · p95=${p95.toFixed(1)} ms · cuerpo máx=${(maxBytes / 1024).toFixed(1)} KB`,
    );

    expect(p95).toBeLessThanOrEqual(300);
    expect(maxBytes).toBeLessThanOrEqual(100 * 1024);
  }, 120_000);
});
