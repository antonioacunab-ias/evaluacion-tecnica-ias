/**
 * Gerente que hace la petición y la única zona en la que puede operar.
 * Tipo plano (sin NestJS ni Prisma): lo usan los casos de uso sin depender del guard.
 */
export interface Gerente {
  username: string;
  zonaId: string;
}
