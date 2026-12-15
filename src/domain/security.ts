export const PASSWORD_SALT = 'formulaclt-2027-v1:';

export const INITIAL_MASTER_USERNAME = 'asaph';

// SHA-256(PASSWORD_SALT + initialRandomPassword). A senha em texto puro nunca e gravada no codigo.
export const INITIAL_MASTER_PASSWORD_HASH =
  'd40f5cc6f945df48b5bbdcde5eb1f80bfd6a8df8cc6139ea0a9ddae65b7304d4';

export async function sha256Hex(input: string | ArrayBuffer | Uint8Array): Promise<string> {
  let raw: Uint8Array;
  if (typeof input === 'string') {
    raw = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    raw = input;
  } else {
    raw = new Uint8Array(input);
  }

  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPassword(password: string): Promise<string> {
  return sha256Hex(`${PASSWORD_SALT}${password.trim()}`);
}

export async function verifyPassword(password: string, expectedHash: string): Promise<boolean> {
  const actualHash = await hashPassword(password);
  return actualHash === expectedHash;
}

export function generateId(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export function generateSessionToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
