let table: Uint32Array | null = null;
export function crc32(bytes: Uint8Array) {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
}
/** Pictures are already compressed, so they are stored as they are. Names are plain ASCII. */
export function zip(files: { name: string; bytes: Uint8Array<ArrayBuffer> }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [], index: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const { name, bytes } of files) {
    const label = new TextEncoder().encode(name), crc = crc32(bytes), local = new Uint8Array(30 + label.length), entry = new Uint8Array(46 + label.length), a = new DataView(local.buffer), b = new DataView(entry.buffer);
    a.setUint32(0, 0x04034b50, true); a.setUint16(4, 20, true); a.setUint16(12, 0x21, true); a.setUint32(14, crc, true); a.setUint32(18, bytes.length, true); a.setUint32(22, bytes.length, true); a.setUint16(26, label.length, true); local.set(label, 30);
    b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true); b.setUint16(6, 20, true); b.setUint16(14, 0x21, true); b.setUint32(16, crc, true); b.setUint32(20, bytes.length, true); b.setUint32(24, bytes.length, true); b.setUint16(28, label.length, true); b.setUint32(42, offset, true); entry.set(label, 46);
    parts.push(local, bytes); index.push(entry); offset += local.length + bytes.length;
  }
  const size = index.reduce((n, e) => n + e.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...index, end], { type: "application/zip" });
}
