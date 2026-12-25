import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  assertStorageKey,
  EVIDENCE_PREFIX,
  type EvidenceStorage,
} from "./evidence-storage.js";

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
    command:
      | PutObjectCommand
      | GetObjectCommand
      | DeleteObjectCommand
      | ListObjectsV2Command
      | DeleteObjectsCommand,
  ): Promise<{
    Body?: { transformToByteArray(): Promise<Uint8Array> };
    Contents?: { Key?: string }[];
    NextContinuationToken?: string;
  }>;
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
    async removeAll() {
      // A listing returns at most 1,000 keys, which is also the most one
      // batch delete accepts, so each page is deleted as it arrives.
      let token: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: EVIDENCE_PREFIX,
            ContinuationToken: token,
          }),
        );
        const keys = (page.Contents ?? []).flatMap((object) =>
          object.Key ? [{ Key: object.Key }] : [],
        );
        if (keys.length > 0) {
          await client.send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: keys, Quiet: true },
            }),
          );
        }
        token = page.NextContinuationToken;
      } while (token);
    },
  };
}
