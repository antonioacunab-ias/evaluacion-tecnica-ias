import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

/**
 * Protección de datos sensibles en la base (documento y cuenta de pago):
 * - encrypt/decrypt: AES-256-GCM (confidencialidad + integridad). Formato "v1.iv.tag.datos" en base64url.
 * - blindIndex: HMAC-SHA256 con otra clave. Es determinista: permite buscar y exigir UNIQUE
 *   sin guardar el dato en claro.
 * Las claves vienen del entorno (en producción, de un gestor de secretos) y nunca del código.
 */
export class DataProtection {
  private readonly encryptionKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(encryptionKeyBase64: string, hmacKeyBase64: string) {
    this.encryptionKey = Buffer.from(encryptionKeyBase64, 'base64');
    this.hmacKey = Buffer.from(hmacKeyBase64, 'base64');
    if (this.encryptionKey.length !== 32 || this.hmacKey.length !== 32) {
      throw new Error('Las claves de protección de datos deben tener 32 bytes (base64)');
    }
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.encryptionKey, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv, cipher.getAuthTag(), data]
      .map((part) => (Buffer.isBuffer(part) ? part.toString('base64url') : part))
      .join('.');
  }

  decrypt(payload: string): string {
    const [version, iv, tag, data] = payload.split('.');
    if (version !== 'v1' || !iv || !tag || !data) throw new Error('Formato cifrado no válido');
    const decipher = createDecipheriv(ALGORITHM, this.encryptionKey, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  blindIndex(value: string): string {
    return createHmac('sha256', this.hmacKey).update(value).digest('hex');
  }

  /** Índice del documento de una persona: "CC:43912876". */
  documentIndex(tipoDocumento: string, numeroDocumento: string): string {
    return this.blindIndex(`${tipoDocumento}:${numeroDocumento}`);
  }
}
