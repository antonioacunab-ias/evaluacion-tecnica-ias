export interface FieldError {
  campo: string;
  mensaje: string;
}

/** Error de la API con el formato común del contrato: { error, mensaje, campos }. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly mensaje: string,
    readonly campos: FieldError[] = [],
    /** Id de la petición (x-request-id): permite encontrar el error en los logs del backend. */
    readonly requestId?: string,
  ) {
    super(mensaje);
    this.name = 'ApiError';
  }

  /** Error de red (sin respuesta del servidor): la petición puede reintentarse. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

let gerente: string | null = null;

/** La sesión registra aquí a la gerente; cada petición la envía en X-Gerente. */
export function setGerente(username: string | null): void {
  gerente = username;
}

/**
 * Cliente HTTP mínimo sobre fetch: JSON de ida y vuelta, errores como ApiError
 * y cancelación con AbortSignal (TanStack Query la usa al cambiar o abandonar una consulta).
 */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(gerente ? { 'X-Gerente': gerente } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'SIN_CONEXION', 'No hay conexión con el servidor');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      mensaje?: string;
      campos?: FieldError[];
    };
    throw new ApiError(
      response.status,
      body.error ?? 'ERROR',
      body.mensaje ?? 'Ocurrió un error',
      body.campos ?? [],
      response.headers.get('x-request-id') ?? undefined,
    );
  }
  return (await response.json()) as T;
}
