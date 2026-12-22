import { describe, expect, it } from "vitest";
import { crc32, buildZip } from "./zip";

const enc = new TextEncoder();

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("buildZip", () => {
  it("writes local headers, central directory and end record for stored entries", () => {
    const zip = buildZip([
      { name: "a.txt", data: enc.encode("hello") },
      { name: "b.txt", data: enc.encode("") },
    ]);
    const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    // End of central directory is the last 22 bytes.
    const eocd = zip.length - 22;
    expect(dv.getUint32(eocd, true)).toBe(0x06054b50);
    expect(dv.getUint16(eocd + 10, true)).toBe(2); // total entries
    const cdOffset = dv.getUint32(eocd + 16, true);
    expect(dv.getUint32(cdOffset, true)).toBe(0x02014b50);
    // First entry: CRC + sizes in the local header, data right after name.
    expect(dv.getUint32(14, true)).toBe(crc32(enc.encode("hello")));
    expect(dv.getUint32(18, true)).toBe(5);
    expect(new TextDecoder().decode(zip.slice(30 + 5, 30 + 5 + 5))).toBe("hello");
  });

  it("flags UTF-8 names", () => {
    const zip = buildZip([{ name: "é.txt", data: enc.encode("x") }]);
    const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(dv.getUint16(6, true) & 0x800).toBe(0x800);
  });
});
