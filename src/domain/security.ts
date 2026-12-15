export const PIN_SALT = 'formulaclt-2027-v1:';

// SHA-256(PIN_SALT + initialRandomPin). O PIN em texto puro nunca e armazenado no codigo.
export const INITIAL_ORGANIZER_PIN_HASH =
  '0526c7f7990c5748420592bc60323c588f53ace645a353174e92ec4e8e22cb7b';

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

export async function hashOrganizerPin(pin: string): Promise<string> {
  return sha256Hex(`${PIN_SALT}${pin.trim()}`);
}

export async function verifyOrganizerPin(pin: string, expectedHash: string): Promise<boolean> {
  const actualHash = await hashOrganizerPin(pin);
  return actualHash === expectedHash;
}

export function generateId(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
