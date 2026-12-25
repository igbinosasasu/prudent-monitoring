import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  assertStorageKey,
  EVIDENCE_PREFIX,
  type EvidenceStorage,
} from "./evidence-storage.js";

/** Files on the API's own disk, for development and tests. */
export function localStorage(directory: string): EvidenceStorage {
  const root = resolve(directory);
  const pathOf = (key: string) => {
    assertStorageKey(key);
    return join(root, key);
  };
  return {
    async put(key, bytes) {
      const path = pathOf(key);
      await mkdir(dirname(path), { recursive: true });
      // wx: never overwrite, so a key collision fails instead of losing a file.
      await writeFile(path, bytes, { flag: "wx" });
    },
    async get(key) {
      return new Uint8Array(await readFile(pathOf(key)));
    },
    async remove(key) {
      await rm(pathOf(key), { force: true });
    },
    async removeAll() {
      await rm(join(root, EVIDENCE_PREFIX), { recursive: true, force: true });
    },
  };
}
