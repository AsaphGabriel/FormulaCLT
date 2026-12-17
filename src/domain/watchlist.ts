const WATCHLIST_KEY = 'formulaclt_watchlist_codes_v1';
const SESSION_TOKEN_KEY = 'formulaclt_manager_token_v1';
const VOTER_KEY_STORAGE = 'formulaclt_fan_voter_key_v1';
const FAN_NAME_STORAGE = 'formulaclt_fan_display_name_v1';

export const DEFAULT_CHAMPIONSHIP_CODE = 'FCLT27';

export function getOrCreateVoterKey(): string {
  if (typeof localStorage === 'undefined') {
    return '00000000-0000-4000-8000-000000000001';
  }
  const existing = localStorage.getItem(VOTER_KEY_STORAGE);
  if (existing && existing.length >= 16) return existing;
  const generated =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `voter-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem(VOTER_KEY_STORAGE, generated);
  return generated;
}

export function loadSavedFanName(): string {
  if (typeof localStorage === 'undefined') return '';
  return localStorage.getItem(FAN_NAME_STORAGE) ?? '';
}

export function saveFanName(name: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(FAN_NAME_STORAGE, name.trim());
}

export function normalizeChampionshipCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function loadWatchlistCodes(): string[] {
  if (typeof localStorage === 'undefined') return [DEFAULT_CHAMPIONSHIP_CODE];
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [DEFAULT_CHAMPIONSHIP_CODE];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_CHAMPIONSHIP_CODE];
    }
    const clean = parsed
      .map((c) => normalizeChampionshipCode(String(c)))
      .filter(Boolean);
    return clean.length > 0 ? Array.from(new Set(clean)) : [DEFAULT_CHAMPIONSHIP_CODE];
  } catch {
    return [DEFAULT_CHAMPIONSHIP_CODE];
  }
}

export function saveWatchlistCodes(codes: string[]): string[] {
  const unique = Array.from(
    new Set(codes.map(normalizeChampionshipCode).filter(Boolean))
  );
  const finalList = unique.length > 0 ? unique : [DEFAULT_CHAMPIONSHIP_CODE];
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(finalList));
  }
  return finalList;
}

export function loadStoredSessionToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(SESSION_TOKEN_KEY);
}

export function saveStoredSessionToken(token: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(SESSION_TOKEN_KEY);
  }
}
