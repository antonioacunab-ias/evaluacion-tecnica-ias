import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request, setGerente } from './http';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

describe('request', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('devuelve el JSON de una respuesta exitosa y antepone /api', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(request('/v1/x')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/x', expect.any(Object));
  });

  it('convierte el formato de error común en ApiError con sus campos y el requestId', async () => {
    const body = {
      error: 'DATOS_INVALIDOS',
      mensaje: 'Inválido',
      campos: [{ campo: 'celular', mensaje: 'x' }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(400, body, { 'x-request-id': 'req-1' })));

    await expect(request('/v1/x')).rejects.toMatchObject({
      status: 400,
      code: 'DATOS_INVALIDOS',
      campos: [{ campo: 'celular', mensaje: 'x' }],
      requestId: 'req-1',
    });
  });

  it('envía X-Gerente cuando hay sesión y no lo envía al cerrarla', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(json(200, {})));
    vi.stubGlobal('fetch', fetchMock);

    setGerente('gerente117');
    await request('/v1/x');
    setGerente(null);
    await request('/v1/x');

    const headers = fetchMock.mock.calls.map(
      ([, init]) => (init as RequestInit).headers as Record<string, string>,
    );
    expect(headers[0]?.['X-Gerente']).toBe('gerente117');
    expect(headers[1]?.['X-Gerente']).toBeUndefined();
  });

  it('usa valores genéricos si el error no trae cuerpo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));

    await expect(request('/v1/x')).rejects.toMatchObject({ status: 500, code: 'ERROR' });
  });

  it('un fallo de red se convierte en ApiError reintentable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await request('/v1/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).isNetworkError).toBe(true);
  });

  it('una cancelación (AbortSignal) se propaga tal cual', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')));

    await expect(request('/v1/x')).rejects.toMatchObject({ name: 'AbortError' });
  });
});
