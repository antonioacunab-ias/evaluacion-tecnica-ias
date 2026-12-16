import { execSync } from 'node:child_process';
import { config } from 'dotenv';

/** Antes de la suite: aplica las migraciones pendientes en app_test (no borra nada). */
export default function globalSetup(): void {
  const env = config({ path: '.env.test', override: true, quiet: true }).parsed ?? {};
  if (!env.DATABASE_URL?.includes('app_test'))
    throw new Error('Las e2e solo corren contra app_test');
  execSync('pnpm exec prisma migrate deploy', { stdio: 'pipe', env: { ...process.env, ...env } });
}
