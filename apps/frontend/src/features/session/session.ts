import { readonly, ref } from 'vue';
import type { QueryClient } from '@tanstack/vue-query';
import { setGerente } from '@/shared/http';

export interface Session {
  usuario: string;
  zonaId: string;
}

/** Prefijo de TODO lo que la app guarda en el navegador: cerrar sesión lo borra completo. */
export const STORAGE_PREFIX = 'aurora:';
const SESSION_KEY = `${STORAGE_PREFIX}session`;

function read(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

/**
 * Sesión de la gerente en sessionStorage: sobrevive a una recarga, se borra al cerrar la pestaña
 * y al cerrar sesión. Una tableta compartida no conserva nada de la gerente anterior.
 */
export function createSessionStore(queryClient: QueryClient) {
  const current = ref<Session | null>(read());
  setGerente(current.value?.usuario ?? null);

  function login(session: Session): void {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Almacenamiento bloqueado: la sesión funciona en memoria (no sobrevive a una recarga).
    }
    current.value = session;
    setGerente(session.usuario);
  }

  /** Deja la tableta lista para la siguiente gerente: sesión, borradores y caché de datos. */
  function logout(): void {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
    }
    queryClient.clear();
    setGerente(null);
    current.value = null;
  }

  return { session: readonly(current), login, logout };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
export const SESSION_STORE = Symbol('session-store');
