import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // `prisma generate` no necesita la base: se permite vacía para instalar sin .env.
    url: process.env.DATABASE_URL ?? '',
  },
});
