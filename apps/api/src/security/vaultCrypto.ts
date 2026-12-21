import crypto from 'node:crypto';
import { config } from '../config.js';

const KEY_ID = 'sandbox-aes256gcm-v1';

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(config.vaultEncryptionKey, 'utf8').digest();
}

export interface EncryptedVaultBlob {
  ciphertextB64: string;
  ivB64: string;
  authTagB64: string;
  keyId: string;
  sha256Fingerprint: string;
  sizeBytes: number;
}

export function encryptVaultPayload(
  payload: Record<string, unknown>,
  fingerprintInput: string
): EncryptedVaultBlob {
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const sha256Fingerprint = crypto
    .createHash('sha256')
    .update(fingerprintInput.trim().toUpperCase(), 'utf8')
    .digest('hex');

  return {
    ciphertextB64: ciphertext.toString('base64'),
    ivB64: iv.toString('base64'),
    authTagB64: authTag.toString('base64'),
    keyId: KEY_ID,
    sha256Fingerprint,
    sizeBytes: plaintext.byteLength,
  };
}

export function decryptVaultPayload(blob: {
  ciphertextB64: string;
  ivB64: string;
  authTagB64: string;
}): Record<string, unknown> {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveAesKey(),
    Buffer.from(blob.ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(blob.authTagB64, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(blob.ciphertextB64, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString('utf8')) as Record<string, unknown>;
}

export function maskDocumentNumber(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '****';
  return `${trimmed.slice(0, 2)}${'*'.repeat(Math.max(2, trimmed.length - 4))}${trimmed.slice(-2)}`;
}
