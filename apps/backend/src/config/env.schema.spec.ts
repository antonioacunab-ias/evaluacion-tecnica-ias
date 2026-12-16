import { validateEnv } from './env.schema';

const key = Buffer.alloc(32, 1).toString('base64');
const base = {
  DATABASE_URL: 'postgresql://a:b@localhost:5432/db',
  DATA_ENCRYPTION_KEY: key,
  DATA_HMAC_KEY: key,
};

describe('validateEnv', () => {
  it('aplica valores por defecto y separa los orígenes de CORS', () => {
    const env = validateEnv({ ...base, CORS_ORIGINS: 'http://a.co, http://b.co' });
    expect(env).toMatchObject({ PORT: 3000, CORS_ORIGINS: ['http://a.co', 'http://b.co'] });
  });

  it('no arranca sin DATABASE_URL ni con claves de tamaño incorrecto (fail fast)', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...base, DATA_ENCRYPTION_KEY: 'YWJj' })).toThrow(
      /DATA_ENCRYPTION_KEY/,
    );
  });
});
