export type EvidenceContentType =
  "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

/** 4 MiB. */
export const EVIDENCE_MAX_BYTES = 4 * 1024 * 1024;

const SIGNATURES: readonly {
  type: EvidenceContentType;
  bytes: readonly (number | null)[];
}[] = [
  { type: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  {
    type: "image/png",
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  // RIFF, four bytes of length, then WEBP.
  {
    type: "image/webp",
    bytes: [
      0x52,
      0x49,
      0x46,
      0x46,
      null,
      null,
      null,
      null,
      0x57,
      0x45,
      0x42,
      0x50,
    ],
  },
];

/**
 * What a file is, read from its first bytes. The name and the type a browser
 * declares are chosen by the uploader, so neither is trusted.
 */
export function evidenceContentType(
  bytes: Uint8Array,
): EvidenceContentType | null {
  const match = SIGNATURES.find(({ bytes: signature }) =>
    signature.every(
      (expected, index) => expected === null || bytes[index] === expected,
    ),
  );
  return match?.type ?? null;
}
