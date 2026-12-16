import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  it('aplica valores por defecto y separa los orígenes de CORS', () => {
    const env = validateEnv({
      DATABASE_URL: 'postgresql://a:b@localhost:5432/db',
      CORS_ORIGINS: 'http://a.co, http://b.co',
    });
    expect(env).toMatchObject({ PORT: 3000, CORS_ORIGINS: ['http://a.co', 'http://b.co'] });
  });

  it('no arranca sin DATABASE_URL (fail fast)', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });
});
