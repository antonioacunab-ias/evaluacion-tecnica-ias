import { randomUUID } from 'node:crypto';
import { createTestApp, resetData, TestApp } from './support/test-app';

/** Persona nueva válida (no está en la semilla). */
const newPerson = (changes: Record<string, unknown> = {}) => ({
  tipoDocumento: 'CC',
  numeroDocumento: '1017654321',
  nombres: 'Sara',
  apellidos: 'Mejía Toro',
  fechaNacimiento: '1995-06-10',
  celular: '3001234567',
  zonaId: '052',
  cuentaPago: { banco: 'BANCOLOMBIA', tipo: 'AHORROS', numero: '12345678901' },
  autorizaTratamientoDatos: true,
  ...changes,
});

describe('POST /api/v1/asesoras (e2e)', () => {
  let t: TestApp;
  const post = (body: unknown, gerente = 'gerente052') =>
    t
      .http()
      .post('/api/v1/asesoras')
      .set('X-Gerente', gerente)
      .send(body as object);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => resetData(t));
  afterAll(() => t.app.close());

  it('inscribe una persona nueva: código nuevo, activa, Bronce; documento y account cifrados', async () => {
    const res = await post(newPerson()).expect(201);
    expect(res.body).toEqual({
      codigo: expect.stringMatching(/^A-\d{7}$/),
      estado: 'activa',
      categoria: 'Bronce',
    });

    const row = await t.prisma.asesora.findUniqueOrThrow({ where: { codigo: res.body.codigo } });
    expect(row.documentoCifrado).not.toContain('1017654321');
    expect(row.cuentaPagoCifrada).not.toContain('12345678901');
    expect(t.protection.decrypt(row.cuentaPagoCifrada as string)).toContain('12345678901');
    expect(row.autorizacionDatosEn).toBeInstanceOf(Date);
  });

  it('sin X-Gerente o con una gerente desconocida responde 401', async () => {
    await t.http().post('/api/v1/asesoras').send(newPerson()).expect(401);
    const res = await post(newPerson(), 'intrusa').expect(401);
    expect(res.body).toMatchObject({ error: 'NO_AUTENTICADO', campos: [] });
  });

  it('una gerente no puede inscribir en otra zona (403)', async () => {
    const res = await post(newPerson({ zonaId: '117' }), 'gerente052').expect(403);
    expect(res.body.error).toBe('ZONA_NO_AUTORIZADA');
  });

  it('datos inválidos → 400 con el detalle por campo y sin guardar nada', async () => {
    const res = await post(
      newPerson({
        numeroDocumento: '123',
        celular: '2001234567',
        fechaNacimiento: '2010-01-01',
        autorizaTratamientoDatos: 'true',
      }),
    ).expect(400);
    expect(res.body.error).toBe('DATOS_INVALIDOS');
    expect(res.body.campos.map((c: { campo: string }) => c.campo)).toEqual([
      'numeroDocumento',
      'fechaNacimiento',
      'celular',
      'autorizaTratamientoDatos',
    ]);
    expect(await t.prisma.asesora.count()).toBe(5);
  });

  it('rechaza campos no declarados (por ejemplo, categoria) con 400', async () => {
    const res = await post(newPerson({ categoria: 'Oro' })).expect(400);
    expect(res.body.campos).toContainEqual({
      campo: 'categoria',
      mensaje: 'property categoria should not exist',
    });
  });

  it.each([
    ['Luz Marina (activa)', 'CC', '43912876'],
    ['Daniela (activa, otra zona)', 'CE', '512398'],
  ])('%s ya tiene vinculación vigente → 409', async (_nombre, tipoDocumento, numeroDocumento) => {
    const res = await post(newPerson({ tipoDocumento, numeroDocumento })).expect(409);
    expect(res.body.error).toBe('VINCULACION_VIGENTE');
  });

  it('reingreso de María Eugenia (retirada con saldo, zona 117) desde la zona 052: conserva código y categoría, pendiente_cartera', async () => {
    const res = await post(
      newPerson({
        numeroDocumento: '21456789',
        nombres: 'María Eugenia',
        apellidos: 'Zapata Úsuga',
        fechaNacimiento: '1968-05-30',
      }),
    ).expect(201);
    expect(res.body).toEqual({
      codigo: 'A-0069911',
      estado: 'pendiente_cartera',
      categoria: 'Plata',
    });

    const row = await t.prisma.asesora.findUniqueOrThrow({ where: { codigo: 'A-0069911' } });
    expect(row).toMatchObject({ zonaId: '052', saldoPendiente: 184500, fechaRetiro: null });
  });

  it('reingreso de Yesenia (retirada sin saldo): conserva su código y queda activa', async () => {
    const res = await post(
      newPerson({ numeroDocumento: '1036654321', fechaNacimiento: '1992-11-02' }),
    ).expect(201);
    expect(res.body).toEqual({ codigo: 'A-0076540', estado: 'activa', categoria: 'Bronce' });
  });

  it('10 inscripciones simultáneas de la misma persona crean un solo registro', async () => {
    const responses = await Promise.all(Array.from({ length: 10 }, () => post(newPerson())));
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(9);
    expect(
      await t.prisma.asesora.count({
        where: { documentoHash: t.protection.documentIndex('CC', '1017654321') },
      }),
    ).toBe(1);
  });

  it('10 reingresos simultáneos de la misma retirada: uno gana y el resto recibe 409', async () => {
    const body = newPerson({ numeroDocumento: '1036654321', fechaNacimiento: '1992-11-02' });
    const responses = await Promise.all(Array.from({ length: 10 }, () => post(body)));
    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(9);
  });

  describe('Idempotency-Key (conexión intermitente)', () => {
    it('un reenvío con la misma key devuelve el mismo 201 sin duplicar', async () => {
      const key = randomUUID();
      const first = await post(newPerson()).set('Idempotency-Key', key).expect(201);
      const retry = await post(newPerson()).set('Idempotency-Key', key).expect(201);

      expect(retry.body).toEqual(first.body);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(await t.prisma.asesora.count()).toBe(6);
    });

    it('la misma key con otros datos → 409 IDEMPOTENCY_KEY_REUTILIZADA', async () => {
      const key = randomUUID();
      await post(newPerson()).set('Idempotency-Key', key).expect(201);
      const res = await post(newPerson({ nombres: 'Otra' }))
        .set('Idempotency-Key', key)
        .expect(409);
      expect(res.body.error).toBe('IDEMPOTENCY_KEY_REUTILIZADA');
    });

    it('si la inscripción falla, la key se libera para poder corregir y reenviar', async () => {
      const key = randomUUID();
      await post(newPerson({ celular: '1' }))
        .set('Idempotency-Key', key)
        .expect(400);
      await post(newPerson()).set('Idempotency-Key', key).expect(201);
    });
  });

  describe('claves de idempotencia vencidas o huérfanas (R-16)', () => {
    it('una clave que quedó en PROCESANDO tras una caída se reutiliza después de un minuto', async () => {
      const key = randomUUID();
      await t.prisma.idempotencyKey.create({
        data: {
          scope: 'gerente052:POST:/api/v1/asesoras',
          key,
          requestHash: 'x'.repeat(64),
          status: 'PROCESSING',
          createdAt: new Date(Date.now() - 5 * 60 * 1000),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await post(newPerson()).set('Idempotency-Key', key).expect(201);
    });

    it('una clave vencida no bloquea ni repite: se trata como nueva', async () => {
      const key = randomUUID();
      await t.prisma.idempotencyKey.create({
        data: {
          scope: 'gerente052:POST:/api/v1/asesoras',
          key,
          requestHash: 'y'.repeat(64),
          status: 'COMPLETED',
          responseCode: 201,
          responseBody: { codigo: 'A-0000001', estado: 'activa', categoria: 'Bronce' },
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      const res = await post(newPerson()).set('Idempotency-Key', key).expect(201);
      expect(res.body.codigo).not.toBe('A-0000001');
    });
  });

  it('el reingreso no sobrescribe saldo ni categoría (los gestionan otros procesos)', async () => {
    await post(newPerson({ numeroDocumento: '21456789', fechaNacimiento: '1968-05-30' })).expect(
      201,
    );
    const row = await t.prisma.asesora.findUniqueOrThrow({ where: { codigo: 'A-0069911' } });
    expect(row).toMatchObject({ saldoPendiente: 184500, categoria: 'Plata' });
  });

  it('las respuestas no se guardan en la caché HTTP de la tableta', async () => {
    const res = await post(newPerson()).expect(201);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
