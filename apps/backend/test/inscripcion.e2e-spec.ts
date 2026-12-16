import { randomUUID } from 'node:crypto';
import { createTestApp, reiniciarDatos, TestApp } from './support/test-app';

/** Persona nueva válida (no está en la semilla). */
const nueva = (cambios: Record<string, unknown> = {}) => ({
  tipoDocumento: 'CC',
  numeroDocumento: '1017654321',
  nombres: 'Sara',
  apellidos: 'Mejía Toro',
  fechaNacimiento: '1995-06-10',
  celular: '3001234567',
  zonaId: '052',
  cuentaPago: { banco: 'BANCOLOMBIA', tipo: 'AHORROS', numero: '12345678901' },
  autorizaTratamientoDatos: true,
  ...cambios,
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
  beforeEach(() => reiniciarDatos(t));
  afterAll(() => t.app.close());

  it('inscribe una persona nueva: código nuevo, activa, Bronce; documento y cuenta cifrados', async () => {
    const res = await post(nueva()).expect(201);
    expect(res.body).toEqual({
      codigo: expect.stringMatching(/^A-\d{7}$/),
      estado: 'activa',
      categoria: 'Bronce',
    });

    const fila = await t.prisma.asesora.findUniqueOrThrow({ where: { codigo: res.body.codigo } });
    expect(fila.documentoCifrado).not.toContain('1017654321');
    expect(fila.cuentaPagoCifrada).not.toContain('12345678901');
    expect(t.protection.decrypt(fila.cuentaPagoCifrada as string)).toContain('12345678901');
    expect(fila.autorizacionDatosEn).toBeInstanceOf(Date);
  });

  it('sin X-Gerente o con una gerente desconocida responde 401', async () => {
    await t.http().post('/api/v1/asesoras').send(nueva()).expect(401);
    const res = await post(nueva(), 'intrusa').expect(401);
    expect(res.body).toMatchObject({ error: 'NO_AUTENTICADO', campos: [] });
  });

  it('una gerente no puede inscribir en otra zona (403)', async () => {
    const res = await post(nueva({ zonaId: '117' }), 'gerente052').expect(403);
    expect(res.body.error).toBe('ZONA_NO_AUTORIZADA');
  });

  it('datos inválidos → 400 con el detalle por campo y sin guardar nada', async () => {
    const res = await post(
      nueva({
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
    const res = await post(nueva({ categoria: 'Oro' })).expect(400);
    expect(res.body.campos).toContainEqual({
      campo: 'categoria',
      mensaje: 'property categoria should not exist',
    });
  });

  it.each([
    ['Luz Marina (activa)', 'CC', '43912876'],
    ['Daniela (activa, otra zona)', 'CE', '512398'],
  ])('%s ya tiene vinculación vigente → 409', async (_nombre, tipoDocumento, numeroDocumento) => {
    const res = await post(nueva({ tipoDocumento, numeroDocumento })).expect(409);
    expect(res.body.error).toBe('VINCULACION_VIGENTE');
  });

  it('reingreso de María Eugenia (retirada con saldo, zona 117) desde la zona 052: conserva código y categoría, pendiente_cartera', async () => {
    const res = await post(
      nueva({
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

    const fila = await t.prisma.asesora.findUniqueOrThrow({ where: { codigo: 'A-0069911' } });
    expect(fila).toMatchObject({ zonaId: '052', saldoPendiente: 184500, fechaRetiro: null });
  });

  it('reingreso de Yesenia (retirada sin saldo): conserva su código y queda activa', async () => {
    const res = await post(
      nueva({ numeroDocumento: '1036654321', fechaNacimiento: '1992-11-02' }),
    ).expect(201);
    expect(res.body).toEqual({ codigo: 'A-0076540', estado: 'activa', categoria: 'Bronce' });
  });

  it('10 inscripciones simultáneas de la misma persona crean un solo registro', async () => {
    const respuestas = await Promise.all(Array.from({ length: 10 }, () => post(nueva())));
    const estados = respuestas.map((r) => r.status).sort();
    expect(estados.filter((s) => s === 201)).toHaveLength(1);
    expect(estados.filter((s) => s === 409)).toHaveLength(9);
    expect(
      await t.prisma.asesora.count({
        where: { documentoHash: t.protection.documentIndex('CC', '1017654321') },
      }),
    ).toBe(1);
  });

  it('10 reingresos simultáneos de la misma retirada: uno gana y el resto recibe 409', async () => {
    const body = nueva({ numeroDocumento: '1036654321', fechaNacimiento: '1992-11-02' });
    const respuestas = await Promise.all(Array.from({ length: 10 }, () => post(body)));
    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(1);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(9);
  });

  describe('Idempotency-Key (conexión intermitente)', () => {
    it('un reenvío con la misma clave devuelve el mismo 201 sin duplicar', async () => {
      const clave = randomUUID();
      const primera = await post(nueva()).set('Idempotency-Key', clave).expect(201);
      const reenvio = await post(nueva()).set('Idempotency-Key', clave).expect(201);

      expect(reenvio.body).toEqual(primera.body);
      expect(reenvio.headers['idempotent-replayed']).toBe('true');
      expect(await t.prisma.asesora.count()).toBe(6);
    });

    it('la misma clave con otros datos → 409 IDEMPOTENCY_KEY_REUTILIZADA', async () => {
      const clave = randomUUID();
      await post(nueva()).set('Idempotency-Key', clave).expect(201);
      const res = await post(nueva({ nombres: 'Otra' }))
        .set('Idempotency-Key', clave)
        .expect(409);
      expect(res.body.error).toBe('IDEMPOTENCY_KEY_REUTILIZADA');
    });

    it('si la inscripción falla, la clave se libera para poder corregir y reenviar', async () => {
      const clave = randomUUID();
      await post(nueva({ celular: '1' }))
        .set('Idempotency-Key', clave)
        .expect(400);
      await post(nueva()).set('Idempotency-Key', clave).expect(201);
    });
  });
});
