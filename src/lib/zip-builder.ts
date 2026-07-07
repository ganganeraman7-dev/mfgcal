/**
 * Minimal ZIP file builder (stored/no-compression method).
 * Works in Cloudflare Workers runtime — no external dependencies.
 * Produces a valid ZIP archive with folder paths in entry names.
 */

interface ZipEntry {
  name: string; // e.g. 'Customer Documents/file.pdf'
  data: Uint8Array;
}

export class ZipBuilder {
  private entries: ZipEntry[] = [];

  /** Add a file to the archive. `name` supports folder paths using '/'. */
  addFile(name: string, data: Uint8Array | ArrayBuffer): void {
    const uint8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.entries.push({ name, data: uint8 });
  }

  /** Build the complete ZIP file and return as ArrayBuffer. */
  build(): ArrayBuffer {
    const encoder = new TextEncoder();
    const localHeaders: Uint8Array[] = [];
    const centralHeaders: Uint8Array[] = [];
    let localOffset = 0;

    for (const entry of this.entries) {
      const nameBytes = encoder.encode(entry.name);
      const crc = crc32(entry.data);
      const fileSize = entry.data.length;

      // Local file header (30 bytes + name + data)
      const localHeader = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);   // Local file header signature
      lv.setUint16(4, 20, true);            // Version needed (2.0)
      lv.setUint16(6, 0, true);             // General purpose bit flag
      lv.setUint16(8, 0, true);             // Compression method: stored
      lv.setUint16(10, 0, true);            // Last mod file time
      lv.setUint16(12, 0, true);            // Last mod file date
      lv.setUint32(14, crc, true);          // CRC-32
      lv.setUint32(18, fileSize, true);     // Compressed size
      lv.setUint32(22, fileSize, true);     // Uncompressed size
      lv.setUint16(26, nameBytes.length, true); // File name length
      lv.setUint16(28, 0, true);            // Extra field length
      new Uint8Array(localHeader).set(nameBytes, 30);

      localHeaders.push(new Uint8Array(localHeader));
      localHeaders.push(entry.data);

      // Central directory header (46 bytes + name)
      const centralHeader = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);    // Central dir signature
      cv.setUint16(4, 20, true);            // Version made by
      cv.setUint16(6, 20, true);            // Version needed
      cv.setUint16(8, 0, true);             // Flags
      cv.setUint16(10, 0, true);            // Compression: stored
      cv.setUint16(12, 0, true);            // Mod time
      cv.setUint16(14, 0, true);            // Mod date
      cv.setUint32(16, crc, true);          // CRC-32
      cv.setUint32(20, fileSize, true);     // Compressed size
      cv.setUint32(24, fileSize, true);     // Uncompressed size
      cv.setUint16(28, nameBytes.length, true); // File name length
      cv.setUint16(30, 0, true);            // Extra field length
      cv.setUint16(32, 0, true);            // File comment length
      cv.setUint16(34, 0, true);            // Disk number start
      cv.setUint16(36, 0, true);            // Internal file attributes
      cv.setUint32(38, 0, true);            // External file attributes
      cv.setUint32(42, localOffset, true);  // Relative offset of local header
      new Uint8Array(centralHeader).set(nameBytes, 46);

      centralHeaders.push(new Uint8Array(centralHeader));

      localOffset += 30 + nameBytes.length + fileSize;
    }

    const centralDirOffset = localOffset;
    let centralDirSize = 0;
    for (const ch of centralHeaders) centralDirSize += ch.length;

    // End of central directory record (22 bytes)
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);       // EOCD signature
    ev.setUint16(4, 0, true);                // Disk number
    ev.setUint16(6, 0, true);                // Disk with central dir
    ev.setUint16(8, this.entries.length, true);  // Entries on this disk
    ev.setUint16(10, this.entries.length, true); // Total entries
    ev.setUint32(12, centralDirSize, true);  // Size of central directory
    ev.setUint32(16, centralDirOffset, true); // Offset of central directory
    ev.setUint16(20, 0, true);               // Comment length

    // Concatenate all parts
    const totalSize = localOffset + centralDirSize + 22;
    const result = new Uint8Array(totalSize);
    let offset = 0;

    for (const lh of localHeaders) {
      result.set(lh, offset);
      offset += lh.length;
    }
    for (const ch of centralHeaders) {
      result.set(ch, offset);
      offset += ch.length;
    }
    result.set(new Uint8Array(eocd), offset);

    return result.buffer;
  }
}

/**
 * CRC-32 implementation (standard polynomial 0xEDB88320).
 */
function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
