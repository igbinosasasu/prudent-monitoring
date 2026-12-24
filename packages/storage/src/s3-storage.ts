import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { assertStorageKey, type EvidenceStorage } from "./evidence-storage.js";

export interface S3Settings {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** The part of the S3 client this driver uses, so tests can stand in for it. */
export interface ObjectClient {
  send(
    command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand,
  ): Promise<{ Body?: { transformToByteArray(): Promise<Uint8Array> } }>;
}

/** Any S3-compatible bucket; Cloudflare R2 in production. */
export function s3Storage(
  settings: S3Settings,
  client: ObjectClient = new S3Client({
    endpoint: settings.endpoint,
    region: settings.region,
    credentials: {
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
    },
  }),
): EvidenceStorage {
  const { bucket } = settings;
  return {
    async put(key, bytes, contentType) {
      assertStorageKey(key);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
          // Refuse to replace an object that already exists.
          IfNoneMatch: "*",
        }),
      );
    },
    async get(key) {
      assertStorageKey(key);
      const object = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (!object.Body) throw new Error(`Object ${key} has no body`);
      return object.Body.transformToByteArray();
    },
    async remove(key) {
      assertStorageKey(key);
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}
