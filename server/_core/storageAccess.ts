/**
 * Storage key policy. Only two prefixes are signed: read-only public assets
 * (`public/…`) and each account's own folder (`users/{userId}/…`). Keys are
 * rejected before any presign request reaches the storage provider.
 */
export const STORAGE_PUBLIC_PREFIX = "public/";
export const STORAGE_USERS_PREFIX = "users/";
const MAX_KEY_LENGTH = 512;
const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export type StorageKeyResult =
  | { ok: true; key: string }
  | { ok: false; status: 400 | 403; reason: string };

export function userStoragePrefix(userId: number): string {
  return `${STORAGE_USERS_PREFIX}${userId}/`;
}

export function isPublicStorageKey(key: string): boolean {
  return key.startsWith(STORAGE_PUBLIC_PREFIX) && key.length > STORAGE_PUBLIC_PREFIX.length;
}

/** Shape checks: non-empty, bounded, ASCII-safe, no dot segments or traversal. */
export function validateStorageKey(raw: unknown): StorageKeyResult {
  if (typeof raw !== "string" || raw.length === 0) {
    return { ok: false, status: 400, reason: "Missing storage key" };
  }
  if (raw.length > MAX_KEY_LENGTH) {
    return { ok: false, status: 400, reason: "Storage key too long" };
  }
  // A literal '%' is never part of a legitimate generated key; refusing it
  // blocks percent-encoded traversal that might be decoded downstream.
  if (!SAFE_KEY.test(raw) || raw.includes("//") || raw.endsWith("/")) {
    return { ok: false, status: 400, reason: "Malformed storage key" };
  }
  const segments = raw.split("/");
  if (segments.some((segment) => segment.length === 0 || segment === "." || segment === "..")) {
    return { ok: false, status: 400, reason: "Invalid storage key path" };
  }
  return { ok: true, key: raw };
}

/** Policy for the authenticated `/manus-storage` proxy. */
export function authorizeUserStorageKey(userId: number, raw: unknown): StorageKeyResult {
  if (!Number.isInteger(userId) || userId <= 0) {
    return { ok: false, status: 403, reason: "Account cannot access storage" };
  }
  const shape = validateStorageKey(raw);
  if (!shape.ok) return shape;
  const { key } = shape;
  if (isPublicStorageKey(key) || key.startsWith(userStoragePrefix(userId))) {
    return shape;
  }
  return { ok: false, status: 403, reason: "Storage key is not authorized for this account" };
}

/** Policy for the unauthenticated read-only public asset route. */
export function authorizePublicStorageKey(raw: unknown): StorageKeyResult {
  const shape = validateStorageKey(raw);
  if (!shape.ok) return shape;
  if (!isPublicStorageKey(shape.key)) {
    return { ok: false, status: 403, reason: "Not a public storage key" };
  }
  return shape;
}
