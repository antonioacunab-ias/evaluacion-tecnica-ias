import type { AsesoraStatus, Category } from './asesora';

/** Fila del listado: solo lo que la pantalla necesita (sin documento, cuenta, dirección ni saldo). */
export interface AsesoraSummary {
  codigo: string;
  nombreCompleto: string;
  celular: string;
  estado: AsesoraStatus;
  categoria: Category;
}

export interface Page<T> {
  items: T[];
  pagina: number;
  tamano: number;
  total: number;
}

/** "3226670098" → "•••••••098": la gerente reconoce a la asesora sin exponer el número completo. */
export function maskPhone(phone: string): string {
  return '•'.repeat(Math.max(phone.length - 3, 0)) + phone.slice(-3);
}
