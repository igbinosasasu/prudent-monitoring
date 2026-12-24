import { describe, expect, it } from "vitest";
import { evidenceContentType } from "./evidence-files.js";

const of = (...bytes: number[]) => new Uint8Array(bytes);
// ASCII only, which is all these signatures need.
const text = (value: string) =>
  Uint8Array.from(value, (character) => character.charCodeAt(0));

describe("evidenceContentType", () => {
  it("knows each allowed type by its first bytes", () => {
    expect(evidenceContentType(text("%PDF-1.7\n"))).toBe("application/pdf");
    expect(evidenceContentType(of(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(
      evidenceContentType(of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe("image/png");
    expect(
      evidenceContentType(text("RIFF\u0001\u0002\u0003\u0004WEBPVP8 ")),
    ).toBe("image/webp");
  });

  it("refuses a text file whatever it is called, and a file too short to tell", () => {
    expect(
      evidenceContentType(text("warehouse.pdf is really text")),
    ).toBeNull();
    expect(evidenceContentType(text("RIFF0000WAVE"))).toBeNull();
    expect(evidenceContentType(of(0x25, 0x50))).toBeNull();
  });
});
