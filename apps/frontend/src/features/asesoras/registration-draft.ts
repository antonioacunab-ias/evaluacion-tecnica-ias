import { STORAGE_PREFIX } from '@/features/session/session';
import { EMPTY_FORM, type RegistrationForm } from './registration-schema';

export interface Draft {
  form: RegistrationForm;
  /** La misma clave en todos los reintentos de esta inscripción; una nueva tras el éxito. */
  idempotencyKey: string;
}

const key = (usuario: string) => `${STORAGE_PREFIX}draft:${usuario}`;

/**
 * Borrador en sessionStorage (decisión: incluye documento y cuenta para no reescribirlos tras una
 * caída o una recarga). Se borra al inscribir con éxito y al cerrar sesión (prefijo aurora:).
 */
export function loadDraft(usuario: string): Draft {
  try {
    const raw = sessionStorage.getItem(key(usuario));
    if (raw) {
      const draft = JSON.parse(raw) as Draft;
      return { form: { ...EMPTY_FORM, ...draft.form }, idempotencyKey: draft.idempotencyKey };
    }
  } catch {
    // Un borrador corrupto no debe romper la pantalla: se empieza de cero.
  }
  return newDraft();
}

export function saveDraft(usuario: string, draft: Draft): void {
  try {
    sessionStorage.setItem(key(usuario), JSON.stringify(draft));
  } catch {
    // Sin almacenamiento disponible (modo privado o lleno): el formulario sigue funcionando en memoria.
  }
}

export function clearDraft(usuario: string): void {
  try {
    sessionStorage.removeItem(key(usuario));
  } catch {
    // Sin almacenamiento disponible: no hay nada que borrar.
  }
}

export function newDraft(): Draft {
  return { form: { ...EMPTY_FORM }, idempotencyKey: crypto.randomUUID() };
}
