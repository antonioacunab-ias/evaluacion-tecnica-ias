import { config } from 'dotenv';

// Las e2e usan SIEMPRE la base app_test (.env.test), nunca la de desarrollo.
config({ path: '.env.test', override: true, quiet: true });
