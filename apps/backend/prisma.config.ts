import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // La semilla vive en src/scripts y se ejecuta compilada (el cliente generado usa imports .js).
  migrations: { path: 'prisma/migrations', seed: 'node dist/scripts/seed.js' },
  datasource: {
    // `prisma generate` no necesita la base: se permite vacía para instalar sin .env.
    url: process.env.DATABASE_URL ?? '',
  },
});
