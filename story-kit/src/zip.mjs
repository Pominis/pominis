/** Files into one ZIP: words deflated, everything else as it is, as the format asks of pictures and sounds. Up to 4 GB. */
import { open, readFile } from 'node:fs/promises';
import { crc32, deflateRawSync } from 'node:zlib';

const WORDS = /\.(html|js|json|txt|md|vtt)$/;
const MOST = 0xffffffff;

/** `entries`: [{ name, data }] or [{ name, file }]. */
export async function zipFiles(path, entries, signal) {
  const out = await open(path, 'w');
  const list = [];
  let at = 0;
  const write = async (...parts) => {
    for (const part of parts) {
      await out.write(part, 0, part.length, at);
      at += part.length;
    }
    if (at > MOST) throw new Error('more than 4 GB: too large for this ZIP');
  };
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  try {
    for (const one of entries) {
      signal?.throwIfAborted();
      const plain = one.data ?? (await readFile(one.file));
      const packed = WORDS.test(one.name) ? deflateRawSync(plain) : plain;
      const data = packed.length < plain.length ? packed : plain;
      const name = Buffer.from(one.name);
      const facts = Buffer.alloc(26);
      [20, 0x800, data === plain ? 0 : 8, time, day].forEach((value, n) => facts.writeUInt16LE(value, n * 2));
      [crc32(plain), data.length, plain.length].forEach((value, n) => facts.writeUInt32LE(value, 10 + n * 4));
      facts.writeUInt16LE(name.length, 22);
      const where = Buffer.alloc(14);
      where.writeUInt32LE(at, 10); // no comment, no attributes, and where it begins
      list.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 3]), facts, where, name);
      await write(Buffer.from([0x50, 0x4b, 3, 4]), facts, name, data);
    }
    const from = at;
    await write(...list);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(at - from, 12);
    end.writeUInt32LE(from, 16);
    await write(end);
  } finally {
    await out.close();
  }
}
