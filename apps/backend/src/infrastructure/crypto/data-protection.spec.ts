import { randomBytes } from 'node:crypto';
import { DataProtection } from './data-protection';

const key = () => randomBytes(32).toString('base64');

describe('DataProtection', () => {
  const protection = new DataProtection(key(), key());

  it('cifra y descifra; dos cifrados del mismo dato son distintos (IV aleatorio)', () => {
    const a = protection.encrypt('10123456789');
    const b = protection.encrypt('10123456789');
    expect(a).not.toBe(b);
    expect(a).not.toContain('10123456789');
    expect(protection.decrypt(a)).toBe('10123456789');
  });

  it('detecta un dato cifrado alterado (integridad de GCM)', () => {
    const payload = protection.encrypt('dato');
    const [v, iv, tag] = payload.split('.');
    expect(() =>
      protection.decrypt(`${v}.${iv}.${tag}.${Buffer.from('otro').toString('base64url')}`),
    ).toThrow();
    expect(() => protection.decrypt('basura')).toThrow('Formato cifrado no válido');
  });

  it('el índice del documento es determinista y distingue tipo y número', () => {
    expect(protection.documentIndex('CC', '43912876')).toBe(
      protection.documentIndex('CC', '43912876'),
    );
    expect(protection.documentIndex('CC', '43912876')).not.toBe(
      protection.documentIndex('CE', '43912876'),
    );
    expect(protection.documentIndex('CC', '43912876')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rechaza claves que no son de 32 bytes', () => {
    expect(() => new DataProtection('corta', key())).toThrow(/32 bytes/);
  });
});
