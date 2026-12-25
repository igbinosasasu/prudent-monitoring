/** Where evidence files live. Reports keep only the key and the checksum. */
export interface EvidenceStorage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  /** Removing a key that is already gone is not an error. */
  remove(key: string): Promise<void>;
  /** Deletes every evidence file. Only the demo reset calls it. */
  removeAll(): Promise<void>;
}

export const EVIDENCE_PREFIX = "evidence/";

// Keys are made by the API, never taken from a request. Checking the shape
// anyway means a bug can never turn into a path outside the storage area.
const KEY_PATTERN = /^evidence\/[0-9a-f-]{36}$/;

export function assertStorageKey(key: string): void {
  if (!KEY_PATTERN.test(key)) {
    throw new Error(`Refusing storage key ${JSON.stringify(key)}`);
  }
}
