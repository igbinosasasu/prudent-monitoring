import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { localStorage } from "../src/local-storage.js";
import { s3Storage, type ObjectClient } from "../src/s3-storage.js";
import { createStorage, storageConfigFrom } from "../src/storage-config.js";

const KEY = "evidence/0b6f5a2e-8d0c-4f43-9f7e-2b1d3c4a5e6f";
const bytes = new TextEncoder().encode("fictional evidence");

describe("storageConfigFrom", () => {
  it("reads the local driver", () => {
    expect(
      storageConfigFrom({ STORAGE_DRIVER: "local", STORAGE_DIR: "./storage" }),
    ).toEqual({ driver: "local", directory: "./storage" });
  });

  it("names every missing setting for the S3 driver", () => {
    expect(() =>
      storageConfigFrom({ STORAGE_DRIVER: "s3", STORAGE_BUCKET: "evidence" }),
    ).toThrow(
      "Missing environment variable(s): STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY. Set them for STORAGE_DRIVER.",
    );
  });

  it("reads a complete S3 configuration", () => {
    const config = storageConfigFrom({
      STORAGE_DRIVER: "s3",
      STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
      STORAGE_BUCKET: "evidence",
      STORAGE_REGION: "auto",
      STORAGE_ACCESS_KEY_ID: "id",
      STORAGE_SECRET_ACCESS_KEY: "secret",
    });
    expect(config.driver).toBe("s3");
    expect(createStorage(config)).toHaveProperty("put");
  });

  it("refuses a missing or unknown driver and a missing directory", () => {
    expect(() => storageConfigFrom({})).toThrow(
      "Missing environment variable(s): STORAGE_DRIVER. Set it to local or s3.",
    );
    expect(() => storageConfigFrom({ STORAGE_DRIVER: "ftp" })).toThrow(
      'STORAGE_DRIVER must be local or s3, not "ftp".',
    );
    expect(() => storageConfigFrom({ STORAGE_DRIVER: "local" })).toThrow(
      "Missing environment variable(s): STORAGE_DIR.",
    );
  });
});

describe("local storage", () => {
  let directory = "";
  afterEach(() => rm(directory, { recursive: true, force: true }));

  it("stores, reads and removes a file, and never overwrites one", async () => {
    directory = await mkdtemp(join(tmpdir(), "evidence-"));
    const storage = createStorage({ driver: "local", directory });
    await storage.put(KEY, bytes, "application/pdf");
    expect(await storage.get(KEY)).toEqual(bytes);
    await expect(storage.put(KEY, bytes, "application/pdf")).rejects.toThrow();
    await storage.remove(KEY);
    await storage.remove(KEY);
    expect(await readdir(join(directory, "evidence"))).toEqual([]);
  });

  it("removes every evidence file at once", async () => {
    directory = await mkdtemp(join(tmpdir(), "evidence-"));
    const storage = localStorage(directory);
    await storage.put(KEY, bytes, "application/pdf");
    await storage.removeAll();
    await storage.removeAll();
    expect(await readdir(directory)).toEqual([]);
  });

  it("refuses a key that could leave the storage directory", async () => {
    directory = await mkdtemp(join(tmpdir(), "evidence-"));
    await expect(
      localStorage(directory).get("evidence/../../etc/passwd"),
    ).rejects.toThrow('Refusing storage key "evidence/../../etc/passwd"');
  });
});

describe("S3 storage", () => {
  const settings = {
    endpoint: "https://account.r2.cloudflarestorage.com",
    bucket: "evidence",
    region: "auto",
    accessKeyId: "id",
    secretAccessKey: "secret",
  };

  it("puts without overwriting, gets and deletes in the bucket", async () => {
    const sent: unknown[] = [];
    const client: ObjectClient = {
      send: (command) => {
        sent.push(command);
        return Promise.resolve({
          Body: { transformToByteArray: () => Promise.resolve(bytes) },
        });
      },
    };
    const storage = s3Storage(settings, client);
    await storage.put(KEY, bytes, "image/png");
    expect(await storage.get(KEY)).toEqual(bytes);
    await storage.remove(KEY);

    const [put, get, remove] = sent;
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put).toMatchObject({
      input: {
        Bucket: "evidence",
        Key: KEY,
        ContentType: "image/png",
        IfNoneMatch: "*",
      },
    });
    expect(get).toBeInstanceOf(GetObjectCommand);
    expect(remove).toBeInstanceOf(DeleteObjectCommand);
  });

  it("removes every evidence object, one listed page at a time", async () => {
    const sent: unknown[] = [];
    const pages = [
      {
        Contents: [{ Key: KEY }, { Key: "evidence/second" }],
        NextContinuationToken: "next",
      },
      { Contents: [] },
    ];
    const client: ObjectClient = {
      send: (command) => {
        sent.push(command);
        return Promise.resolve(
          command instanceof ListObjectsV2Command ? (pages.shift() ?? {}) : {},
        );
      },
    };
    await s3Storage(settings, client).removeAll();

    const [firstList, batchDelete, secondList] = sent;
    expect(sent).toHaveLength(3);
    expect(firstList).toMatchObject({
      input: { Bucket: "evidence", Prefix: "evidence/" },
    });
    expect(batchDelete).toBeInstanceOf(DeleteObjectsCommand);
    expect(batchDelete).toMatchObject({
      input: {
        Bucket: "evidence",
        Delete: { Objects: [{ Key: KEY }, { Key: "evidence/second" }] },
      },
    });
    expect(secondList).toMatchObject({ input: { ContinuationToken: "next" } });
  });

  it("fails clearly when an object has no body", async () => {
    const client: ObjectClient = { send: () => Promise.resolve({}) };
    await expect(s3Storage(settings, client).get(KEY)).rejects.toThrow(
      `Object ${KEY} has no body`,
    );
  });
});
