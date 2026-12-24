import type { EvidenceStorage } from "./evidence-storage.js";
import { localStorage } from "./local-storage.js";
import { s3Storage, type S3Settings } from "./s3-storage.js";

export type StorageConfig =
  { driver: "local"; directory: string } | ({ driver: "s3" } & S3Settings);

/**
 * Reads STORAGE_DRIVER and the settings that driver needs, and names every
 * missing one at once, so startup fails with one clear message.
 */
export function storageConfigFrom(
  env: Readonly<Record<string, string | undefined>>,
): StorageConfig {
  const value = (name: string) => env[name]?.trim() || undefined;
  const driver = value("STORAGE_DRIVER");
  if (driver === "local") {
    const directory = value("STORAGE_DIR");
    if (!directory) throw missing(["STORAGE_DIR"]);
    return { driver, directory };
  }
  if (driver === "s3") {
    const endpoint = value("STORAGE_ENDPOINT");
    const bucket = value("STORAGE_BUCKET");
    const region = value("STORAGE_REGION");
    const accessKeyId = value("STORAGE_ACCESS_KEY_ID");
    const secretAccessKey = value("STORAGE_SECRET_ACCESS_KEY");
    if (!endpoint || !bucket || !region || !accessKeyId || !secretAccessKey) {
      throw missing(
        Object.entries({
          STORAGE_ENDPOINT: endpoint,
          STORAGE_BUCKET: bucket,
          STORAGE_REGION: region,
          STORAGE_ACCESS_KEY_ID: accessKeyId,
          STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
        })
          .filter(([, found]) => found === undefined)
          .map(([name]) => name),
      );
    }
    return { driver, endpoint, bucket, region, accessKeyId, secretAccessKey };
  }
  throw new Error(
    driver === undefined
      ? "Missing environment variable(s): STORAGE_DRIVER. Set it to local or s3."
      : `STORAGE_DRIVER must be local or s3, not ${JSON.stringify(driver)}.`,
  );
}

function missing(names: readonly string[]): Error {
  return new Error(
    `Missing environment variable(s): ${names.join(", ")}. Set them for STORAGE_DRIVER.`,
  );
}

export function createStorage(config: StorageConfig): EvidenceStorage {
  return config.driver === "local"
    ? localStorage(config.directory)
    : s3Storage(config);
}
