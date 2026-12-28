// Minimal streaming ZIP writer (STORE, no compression, no deps). Receipts are
// already compressed images, and streaming keeps Worker memory flat however
// many receipts there are. Each entry uses a data descriptor (flag bit 3) so
// the CRC/size are written after the bytes, which lets us stream R2 bodies.
// Limit: no ZIP64, so the archive must stay under 4 GiB (R2 receipts are
// capped at 10 MB each; a household's 5 years is far below that).

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

const ZIP32_MAX = 0xffffffff;
const ZIP32_MAX_ENTRIES = 0xffff;

export type ZipEntry = { name: string; data: Uint8Array | ReadableStream<Uint8Array> };

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(d.getUTCFullYear(), 1980);
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

function header(size: number): { bytes: Uint8Array; view: DataView } {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}

/**
 * Streams a ZIP. `entries` is pulled lazily, one at a time, so callers can
 * fetch each file only when it is about to be written.
 */
export function zipStream(entries: AsyncIterable<ZipEntry>, now: Date = new Date()): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const iter = entries[Symbol.asyncIterator]();
  const central: Uint8Array[] = [];
  let offset = 0;
  let count = 0;
  let done = false;
  let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  const emit = (ctl: ReadableStreamDefaultController<Uint8Array>, chunk: Uint8Array) => {
    ctl.enqueue(chunk);
    offset += chunk.length;
  };

  return new ReadableStream<Uint8Array>({
    async pull(ctl) {
      if (done) return;
      const next = await iter.next();
      if (next.done) {
        const cdStart = offset;
        let cdSize = 0;
        for (const c of central) cdSize += c.length;
        // No ZIP64: fail loudly rather than silently wrapping 32/16-bit fields.
        if (count > ZIP32_MAX_ENTRIES || cdStart + cdSize + 22 > ZIP32_MAX) {
          throw new Error("ZIP32 limit exceeded");
        }
        cdSize = 0;
        for (const c of central) {
          emit(ctl, c);
          cdSize += c.length;
        }
        const end = header(22);
        end.view.setUint32(0, 0x06054b50, true);
        end.view.setUint16(8, count, true);
        end.view.setUint16(10, count, true);
        end.view.setUint32(12, cdSize, true);
        end.view.setUint32(16, cdStart, true);
        emit(ctl, end.bytes);
        done = true;
        ctl.close();
        return;
      }
      const { name, data } = next.value;
      const nameBytes = enc.encode(name);
      const localOffset = offset;
      if (count >= ZIP32_MAX_ENTRIES || localOffset > ZIP32_MAX) throw new Error("ZIP32 limit exceeded");
      const local = header(30 + nameBytes.length);
      local.view.setUint32(0, 0x04034b50, true);
      local.view.setUint16(4, 20, true);
      local.view.setUint16(6, 0x0808, true); // bit 3 data descriptor, bit 11 UTF-8 names
      local.view.setUint16(10, time, true);
      local.view.setUint16(12, date, true);
      local.view.setUint16(26, nameBytes.length, true);
      local.bytes.set(nameBytes, 30);
      emit(ctl, local.bytes);

      let crc = 0;
      let size = 0;
      const write = (chunk: Uint8Array) => {
        crc = crc32(chunk, crc);
        size += chunk.length;
        emit(ctl, chunk);
      };
      if (data instanceof Uint8Array) write(data);
      else {
        const reader = data.getReader();
        activeReader = reader;
        try {
          for (;;) {
            const r = await reader.read();
            if (r.done) break;
            write(r.value);
            if (offset > ZIP32_MAX) throw new Error("ZIP32 limit exceeded");
          }
        } finally {
          activeReader = null;
          reader.releaseLock();
        }
      }

      const desc = header(16);
      desc.view.setUint32(0, 0x08074b50, true);
      desc.view.setUint32(4, crc, true);
      desc.view.setUint32(8, size, true);
      desc.view.setUint32(12, size, true);
      emit(ctl, desc.bytes);

      const cd = header(46 + nameBytes.length);
      cd.view.setUint32(0, 0x02014b50, true);
      cd.view.setUint16(4, 20, true);
      cd.view.setUint16(6, 20, true);
      cd.view.setUint16(8, 0x0808, true);
      cd.view.setUint16(12, time, true);
      cd.view.setUint16(14, date, true);
      cd.view.setUint32(16, crc, true);
      cd.view.setUint32(20, size, true);
      cd.view.setUint32(24, size, true);
      cd.view.setUint16(28, nameBytes.length, true);
      cd.view.setUint32(42, localOffset, true);
      cd.bytes.set(nameBytes, 46);
      central.push(cd.bytes);
      count++;
    },
    async cancel(reason) {
      done = true;
      try {
        await activeReader?.cancel(reason);
      } finally {
        await iter.return?.();
      }
    },
  });
}
