import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { InternalServerErrorException } from '@nestjs/common';

const PREFIX = 'enc:v1:';

function encryptionKey(): Buffer {
  const secret =
    process.env.API_KEY_ENCRYPTION_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new InternalServerErrorException(
      'Configure API_KEY_ENCRYPTION_SECRET (32+ characters) to protect provider credentials.',
    );
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  return `${PREFIX}${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(value: string): string {
  if (!value.startsWith(PREFIX)) return value; // migrate legacy plaintext keys on the next settings save
  try {
    const [ivText, tagText, encryptedText] = value
      .slice(PREFIX.length)
      .split(':');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(ivText, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tagText, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new InternalServerErrorException(
      'Stored provider credential could not be decrypted. Verify API_KEY_ENCRYPTION_SECRET.',
    );
  }
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(PREFIX);
}
