import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const KEY_FILE = path.join(process.cwd(), '.data', 'ai-settings.key');
const VERSION = 'v1';

let cachedKey: Buffer | null = null;

function parseKey(value: string): Buffer {
  const trimmed = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const decoded = Buffer.from(trimmed, 'base64');
  if (decoded.length === 32) return decoded;
  throw new Error(
    'APP_ENCRYPTION_KEY は 32 バイトの hex（64 文字）または base64 で指定してください',
  );
}

async function readOrCreateLocalKey(): Promise<Buffer> {
  await mkdir(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
  try {
    const value = (await readFile(KEY_FILE, 'utf8')).trim();
    return parseKey(value);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const generated = randomBytes(32);
  try {
    await writeFile(KEY_FILE, generated.toString('hex'), {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
    await chmod(KEY_FILE, 0o600);
    return generated;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      const value = (await readFile(KEY_FILE, 'utf8')).trim();
      return parseKey(value);
    }
    throw error;
  }
}

async function getEncryptionKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;
  const configured = process.env.APP_ENCRYPTION_KEY?.trim();
  cachedKey = configured
    ? parseKey(configured)
    : await readOrCreateLocalKey();
  return cachedKey;
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString('base64'),
    tag.toString('base64'),
    ciphertext.toString('base64'),
  ].join('.');
}

export async function decryptSecret(value: string): Promise<string> {
  const parts = value.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error('暗号化された設定の形式が正しくありません');
  }
  const key = await getEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
}
