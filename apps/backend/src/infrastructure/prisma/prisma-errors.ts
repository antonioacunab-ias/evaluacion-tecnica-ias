import { Prisma } from '../../generated/prisma/client';

/** P2002: se violó una restricción UNIQUE. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
