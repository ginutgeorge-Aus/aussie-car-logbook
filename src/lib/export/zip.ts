/** One file to place in a ZIP archive. */
export type ZipEntry = { name: string; data: Uint8Array };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/**
 * CRC-32 (IEEE) of a byte array, as ZIP stores it.
 *
 * @param data bytes to checksum.
 */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Builds an uncompressed ("stored") ZIP archive. Receipt photos are already
 * compressed, so storing avoids a dependency and the CPU cost of deflate.
 * Entry names are written as UTF-8; the timestamp is fixed (1980-01-01).
 *
 * @param entries files to include.
 * @returns the ZIP file bytes.
 */
export function buildZip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const prepared = entries.map((e) => ({ ...e, nameBytes: enc.encode(e.name), crc: crc32(e.data) }));
  const centralSize = prepared.reduce((s, e) => s + 46 + e.nameBytes.length, 0);
  const localSize = prepared.reduce((s, e) => s + 30 + e.nameBytes.length + e.data.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const dv = new DataView(out.buffer);
  let pos = 0;
  const offsets: number[] = [];

  for (const e of prepared) {
    offsets.push(pos);
    dv.setUint32(pos, 0x04034b50, true);
    dv.setUint16(pos + 4, 20, true); // version needed
    dv.setUint16(pos + 6, 0x800, true); // UTF-8 names
    dv.setUint16(pos + 8, 0, true); // method: stored
    dv.setUint16(pos + 10, 0, true); // time
    dv.setUint16(pos + 12, 0x21, true); // date 1980-01-01
    dv.setUint32(pos + 14, e.crc, true);
    dv.setUint32(pos + 18, e.data.length, true);
    dv.setUint32(pos + 22, e.data.length, true);
    dv.setUint16(pos + 26, e.nameBytes.length, true);
    dv.setUint16(pos + 28, 0, true); // extra length
    out.set(e.nameBytes, pos + 30);
    out.set(e.data, pos + 30 + e.nameBytes.length);
    pos += 30 + e.nameBytes.length + e.data.length;
  }

  const cdStart = pos;
  prepared.forEach((e, i) => {
    dv.setUint32(pos, 0x02014b50, true);
    dv.setUint16(pos + 4, 20, true); // version made by
    dv.setUint16(pos + 6, 20, true); // version needed
    dv.setUint16(pos + 8, 0x800, true);
    dv.setUint16(pos + 10, 0, true);
    dv.setUint16(pos + 12, 0, true);
    dv.setUint16(pos + 14, 0x21, true);
    dv.setUint32(pos + 16, e.crc, true);
    dv.setUint32(pos + 20, e.data.length, true);
    dv.setUint32(pos + 24, e.data.length, true);
    dv.setUint16(pos + 28, e.nameBytes.length, true);
    // extra, comment, disk, internal + external attrs, all zero.
    dv.setUint32(pos + 42, offsets[i], true);
    out.set(e.nameBytes, pos + 46);
    pos += 46 + e.nameBytes.length;
  });

  dv.setUint32(pos, 0x06054b50, true);
  dv.setUint16(pos + 8, prepared.length, true);
  dv.setUint16(pos + 10, prepared.length, true);
  dv.setUint32(pos + 12, centralSize, true);
  dv.setUint32(pos + 16, cdStart, true);
  return out;
}
