'use strict';
// Files as one ZIP, straight into the answer: each is read from the disk as it goes out, so thousands of photos need no memory.
// Nothing is packed (photos are small already). entries: [{ name, buf }] or [{ name, path }]. Up to 4 GB, more than ROOM allows.
const fs = require('fs');

const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c >>> 0; });
const crcOf = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i += 1) c = T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

module.exports = async function zipTo(res, entries) {
  let at = 0; const list = []; const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const send = (b) => new Promise((ok, no) => {
    if (res.destroyed) { no(new Error('closed')); return; }
    at += b.length; if (res.write(b)) { ok(); return; }
    const end = () => { res.off('drain', go); no(new Error('closed')); }; const go = () => { res.off('close', end); ok(); };
    res.once('drain', go); res.once('close', end);
  });
  const head = (name, crc, size) => { const h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8); h.writeUInt32LE(crc, 10); h.writeUInt32LE(size, 14); h.writeUInt32LE(size, 18); h.writeUInt16LE(name.length, 22); return h; };
  try {
    for (const e of entries) {
      let buf = e.buf; if (!buf) try { buf = await fs.promises.readFile(e.path); } catch { continue; } // gone meanwhile
      const name = Buffer.from(e.name); const h = head(name, crcOf(buf), buf.length); list.push({ name, h, at });
      await send(Buffer.concat([Buffer.from('PK\x03\x04'), h, name])); await send(buf);
    }
    const from = at;
    for (const e of list) { const tail = Buffer.alloc(14); tail.writeUInt32LE(e.at, 10); await send(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), e.h, tail, e.name])); }
    const end = Buffer.alloc(22); end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(at - from, 12); end.writeUInt32LE(from, 16);
    res.end(end);
  } catch { res.destroy(); }
};
