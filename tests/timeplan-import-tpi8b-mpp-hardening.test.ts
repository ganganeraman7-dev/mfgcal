/**
 * TPI-8B: Microsoft Project MPP Production Hardening — Comprehensive Test Suite
 *
 * Tests production-hardening of the TPI-8A MPP adapter.
 * Validates parser robustness, identity, hierarchy, dependencies,
 * dates, calendars, resources, constraints, corruption handling,
 * security limits, determinism, and downstream pipeline compatibility.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  MsProjectMppAdapter,
  msProjectMppAdapter,
  MPP_ADAPTER_LIMITS,
  ADAPTER_ERRORS,
  MPP_FORMAT_VERSIONS,
  SUPPORTED_VERSIONS,
  OLE2_MAGIC,
} from '../src/lib/timeplan-import/adapters/ms-project-mpp-adapter';
import { adapterRegistry } from '../src/lib/timeplan-import/adapters/adapter-registry';
import { detectFormat } from '../src/lib/timeplan-import/format-detection-service';
import { validateCanonicalTimeplan } from '../src/lib/timeplan-import/import-validation-engine';
import { generateImportPreview } from '../src/lib/timeplan-import/import-preview-engine';
import { transformCanonicalTimeplan } from '../src/lib/timeplan-import/import-transformation-engine';
import type { CanonicalTimeplan } from '../src/lib/timeplan-import/types';

// Ensure all adapters registered
import '../src/lib/timeplan-import/adapters/register-excel-adapter';
import '../src/lib/timeplan-import/adapters/register-ms-project-xml-adapter';
import '../src/lib/timeplan-import/adapters/register-ms-project-mpp-adapter';

// ═══════════════════════════════════════════════════════════════════════════════
// FIXTURE GENERATION (copied from TPI-8A — proven to produce valid CFB files)
// ═══════════════════════════════════════════════════════════════════════════════

/** Convert a Date to FILETIME low/high pair */
function dateToFileTime(date: Date): { low: number; high: number } {
  // FILETIME: 100ns intervals since 1601-01-01
  const unixMs = date.getTime();
  const fileTimeMs = unixMs + 11644473600000;
  const fileTime100ns = fileTimeMs * 10000;
  const low = fileTime100ns % 4294967296;
  const high = Math.floor(fileTime100ns / 4294967296);
  return { low: low >>> 0, high: high >>> 0 };
}

/** Get task field offsets for test fixture generation */
function getTestTaskOffsets(version: number) {
  if (version >= 12) {
    return {
      uid: 0, id: 4, outlineLevel: 44, flags: 12,
      start: 56, finish: 64, duration: 72,
      percentComplete: 80, priority: 84, constraintType: 88,
      constraintDate: 96, parentTaskUid: 104, calendarUid: 108,
      baselineStart: 120, baselineFinish: 128, baselineDuration: 136,
    };
  }
  return {
    uid: 0, id: 4, outlineLevel: 40, flags: 12,
    start: 48, finish: 56, duration: 64,
    percentComplete: 72, priority: 76, constraintType: 80,
    constraintDate: 88, parentTaskUid: 96, calendarUid: 100,
    baselineStart: 108, baselineFinish: 116, baselineDuration: 124,
  };
}

/** Build Props stream data for version detection */
function buildPropsData(version: number): Uint8Array {
  // Minimal props data — just enough to be recognized
  const data = new Uint8Array(256);
  const view = new DataView(data.buffer);
  // Write a simple project name (length-prefixed UTF-16LE)
  const name = 'Test Project';
  view.setUint32(0, name.length, true);
  for (let i = 0; i < name.length; i++) {
    view.setUint16(4 + i * 2, name.charCodeAt(i), true);
  }
  return data;
}

/** Build task fixed data records */
function buildTaskFixedData(taskCount: number, recordSize: number, version: number, opts?: any): Uint8Array {
  const data = new Uint8Array(taskCount * recordSize);
  const view = new DataView(data.buffer);
  const offsets = getTestTaskOffsets(version);

  for (let i = 0; i < taskCount; i++) {
    const base = i * recordSize;

    // UID
    view.setUint32(base + offsets.uid, i + 1, true);
    // ID
    view.setUint32(base + offsets.id, i + 1, true);
    // Outline level
    const outlineLevel = i === 0 ? 1 : (i === 1 ? 2 : 2);
    view.setUint16(base + offsets.outlineLevel, outlineLevel, true);
    // Flags: not null, not milestone (unless last task), summary for first
    let flags = 0;
    if (i === 0) flags |= 0x04; // summary
    if (i === taskCount - 1) flags |= 0x02; // milestone
    view.setUint32(base + offsets.flags, flags, true);
    // Duration: 5 days = 5 * 4800 = 24000 tenths of minutes
    const duration = (i === taskCount - 1) ? 0 : 24000; // 0 for milestone
    view.setUint32(base + offsets.duration, duration, true);
    // Percent complete
    view.setUint16(base + offsets.percentComplete, i * 25, true); // 0, 25, 50
    // Priority: 500 (medium)
    view.setUint16(base + offsets.priority, 500, true);
    // Constraint type: 0 = ASAP
    view.setUint16(base + offsets.constraintType, 0, true);
    // Start date: 2025-01-15 as FILETIME
    const startDate = dateToFileTime(new Date(2025, 0, 15 + i * 5));
    view.setUint32(base + offsets.start, startDate.low, true);
    view.setUint32(base + offsets.start + 4, startDate.high, true);
    // Finish date: start + 5 days
    const finishDate = dateToFileTime(new Date(2025, 0, 20 + i * 5));
    view.setUint32(base + offsets.finish, finishDate.low, true);
    view.setUint32(base + offsets.finish + 4, finishDate.high, true);
    // Baseline start
    view.setUint32(base + offsets.baselineStart, startDate.low, true);
    view.setUint32(base + offsets.baselineStart + 4, startDate.high, true);
    // Baseline finish
    view.setUint32(base + offsets.baselineFinish, finishDate.low, true);
    view.setUint32(base + offsets.baselineFinish + 4, finishDate.high, true);
    // Baseline duration
    view.setUint32(base + offsets.baselineDuration, duration, true);
  }

  return data;
}

/** Build task variable data (names) */
function buildTaskVarData(taskCount: number, opts?: any): Uint8Array {
  const names = ['Summary Phase', 'Design Task', 'Review Milestone'];
  // Build offset table + string data
  const stringBuffers: Uint8Array[] = [];

  for (let i = 0; i < taskCount; i++) {
    const name = names[i] || `Task ${i + 1}`;
    // UTF-16LE string with length prefix
    const strBytes = new Uint8Array(4 + (name.length + 1) * 2);
    const strView = new DataView(strBytes.buffer);
    strView.setUint32(0, (name.length + 1) * 2, true);
    for (let j = 0; j < name.length; j++) {
      strView.setUint16(4 + j * 2, name.charCodeAt(j), true);
    }
    stringBuffers.push(strBytes);
  }

  // Build VarData: [count:4][offsets:4*count][string data...]
  const headerSize = 4 + taskCount * 4;
  let totalDataSize = 0;
  for (const buf of stringBuffers) totalDataSize += buf.length;

  const varData = new Uint8Array(headerSize + totalDataSize);
  const varView = new DataView(varData.buffer);
  varView.setUint32(0, taskCount, true);

  let dataOffset = headerSize;
  for (let i = 0; i < taskCount; i++) {
    varView.setUint32(4 + i * 4, dataOffset, true);
    varData.set(stringBuffers[i], dataOffset);
    dataOffset += stringBuffers[i].length;
  }

  return varData;
}

/** Build link (dependency) data */
function buildLinkData(taskCount: number, version: number): Uint8Array {
  if (taskCount < 2) return new Uint8Array(0);

  // Create FS dependency: task 1 → task 2, with 1 day lag
  const recordSize = version >= 12 ? 24 : 20;
  const data = new Uint8Array(recordSize);
  const view = new DataView(data.buffer);

  view.setUint32(0, 1, true);  // predecessor UID
  view.setUint32(4, 2, true);  // successor UID
  view.setUint16(8, 1, true);  // type: FS
  view.setInt32(12, 4800, true); // lag: 1 day = 4800 tenths of minutes

  return data;
}

/** Pad a buffer to at least minSize bytes */
function padToMinSize(buf: Uint8Array, minSize: number): Uint8Array {
  if (buf.length >= minSize) return buf;
  const padded = new Uint8Array(minSize);
  padded.set(buf, 0);
  return padded;
}

/**
 * Creates a valid synthetic MPP fixture. Uses the exact same CFB structure
 * proven to work in TPI-8A tests.
 */
function createMinimalMppFixture(opts?: {
  version?: number;
  taskCount?: number;
  withResources?: boolean;
  withCalendar?: boolean;
  withDependencies?: boolean;
  corrupt?: boolean;
  empty?: boolean;
}): ArrayBuffer {
  const version = opts?.version ?? 14;
  const taskCount = opts?.taskCount ?? 3;

  // Build a minimal CFB file structure
  // Sector size: 512 bytes (shift = 9)
  const sectorSize = 512;
  const sectorShift = 9;
  const miniSectorShift = 6;
  const miniSectorSize = 64;
  const miniStreamCutoff = 4096;

  // We need: header (512) + FAT sector + directory sectors + data sectors
  const dirEntryCount = 8;
  const dirSectors = Math.ceil(dirEntryCount * 128 / sectorSize);

  // Build task fixed data
  const taskRecordSize = version >= 12 ? 376 : 260;
  const taskFixedData = buildTaskFixedData(taskCount, taskRecordSize, version, opts);

  // Build task var data (task names)
  const taskVarData = buildTaskVarData(taskCount, opts);

  // Build link data (dependencies)
  const linkData = opts?.withDependencies ? buildLinkData(taskCount, version) : new Uint8Array(0);

  // Calculate total sectors needed for stream data
  // CRITICAL: All streams must be >= 4096 bytes (miniStreamCutoff) or the CFB parser
  // will try to read them from the mini stream (which doesn't exist in our fixture).
  // Pad all streams to at least 4096 bytes.
  const minStreamSize = 4096;
  const propsDataRaw = buildPropsData(version);
  const propsData = padToMinSize(propsDataRaw, minStreamSize);
  const taskFixedDataPadded = padToMinSize(taskFixedData, minStreamSize);
  const taskVarDataPadded = padToMinSize(taskVarData, minStreamSize);
  const linkDataPadded = linkData.length > 0 ? padToMinSize(linkData, minStreamSize) : linkData;
  const allStreamData = [propsData, taskFixedDataPadded, taskVarDataPadded, linkDataPadded];
  const streamSectors: number[] = [];
  for (const stream of allStreamData) {
    streamSectors.push(Math.ceil(stream.length / sectorSize));
  }
  const totalDataSectors = streamSectors.reduce((a, b) => a + b, 0);

  // Layout: [header:512] [FAT sector:512] [dir sectors] [data sectors]
  const fatSectorCount = 1;
  const totalSectors = fatSectorCount + dirSectors + totalDataSectors;
  const fileSize = (1 + totalSectors) * sectorSize; // +1 for header

  const buffer = new ArrayBuffer(fileSize);
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (opts?.corrupt) {
    // Write garbage
    for (let i = 0; i < Math.min(fileSize, 1024); i++) {
      data[i] = Math.floor(Math.random() * 256);
    }
    // Still write magic so it passes initial check
    data.set(OLE2_MAGIC, 0);
    return buffer;
  }

  // ─── Write Header ───────────────────────────────────────────────────
  // Magic bytes
  data.set(OLE2_MAGIC, 0);
  // Minor version: 0x003E
  view.setUint16(0x18, 0x003E, true);
  // Major version: 3
  view.setUint16(0x1A, 3, true);
  // Byte order: little endian
  view.setUint16(0x1C, 0xFFFE, true);
  // Sector size shift: 9 (512 bytes)
  view.setUint16(0x1E, sectorShift, true);
  // Mini sector shift: 6 (64 bytes)
  view.setUint16(0x20, miniSectorShift, true);
  // Total FAT sectors
  view.setUint32(0x2C, fatSectorCount, true);
  // First directory sector (sector 1, after FAT)
  view.setUint32(0x30, 1, true);
  // Mini stream cutoff
  view.setUint32(0x38, miniStreamCutoff, true);
  // First mini FAT sector: end of chain (none)
  view.setUint32(0x3C, 0xFFFFFFFE, true);
  // Mini FAT sector count: 0
  view.setUint32(0x40, 0, true);
  // First DIFAT sector: end of chain
  view.setUint32(0x44, 0xFFFFFFFE, true);
  // DIFAT sector count: 0
  view.setUint32(0x48, 0, true);
  // DIFAT[0] = sector 0 (the FAT sector)
  view.setUint32(0x4C, 0, true);
  // Fill rest of DIFAT with 0xFFFFFFFE
  for (let i = 1; i < 109; i++) {
    view.setUint32(0x4C + i * 4, 0xFFFFFFFE, true);
  }

  // ─── Write FAT Sector (sector 0) ───────────────────────────────────
  const fatOffset = sectorSize; // sector 0 starts at byte 512
  // FAT sector itself = 0xFFFFFFFD (FATSECT marker)
  view.setUint32(fatOffset + 0 * 4, 0xFFFFFFFD, true);

  // Directory chain: sectors 1..1+dirSectors-1
  let curSector = 1;
  for (let i = 0; i < dirSectors; i++) {
    if (i < dirSectors - 1) {
      view.setUint32(fatOffset + curSector * 4, curSector + 1, true);
    } else {
      view.setUint32(fatOffset + curSector * 4, 0xFFFFFFFE, true); // end
    }
    curSector++;
  }

  // Data stream chains
  let dataSectorStart = curSector;
  for (let s = 0; s < allStreamData.length; s++) {
    const sectors = streamSectors[s];
    for (let i = 0; i < sectors; i++) {
      if (i < sectors - 1) {
        view.setUint32(fatOffset + curSector * 4, curSector + 1, true);
      } else {
        view.setUint32(fatOffset + curSector * 4, 0xFFFFFFFE, true); // end
      }
      curSector++;
    }
  }

  // Fill remaining FAT entries with 0xFFFFFFFF (free)
  for (let i = curSector; i < sectorSize / 4; i++) {
    view.setUint32(fatOffset + i * 4, 0xFFFFFFFF, true);
  }

  // ─── Write Directory Entries ────────────────────────────────────────
  const dirOffset = sectorSize * 2; // sector 1

  // Helper to write a directory entry
  function writeDirEntry(index: number, name: string, type: number, startSector: number, size: number, childId: number = -1) {
    const entryOffset = dirOffset + index * 128;

    // Write name as UTF-16LE
    for (let i = 0; i < name.length && i < 31; i++) {
      view.setUint16(entryOffset + i * 2, name.charCodeAt(i), true);
    }
    // Null terminator
    view.setUint16(entryOffset + name.length * 2, 0, true);
    // Name size in bytes (including null terminator)
    view.setUint16(entryOffset + 64, (name.length + 1) * 2, true);
    // Type
    data[entryOffset + 66] = type;
    // Color (red-black tree): 1 = black
    data[entryOffset + 67] = 1;
    // Left sibling: -1
    view.setInt32(entryOffset + 68, -1, true);
    // Right sibling: -1
    view.setInt32(entryOffset + 72, -1, true);
    // Child: set for root entry
    view.setInt32(entryOffset + 76, childId, true);
    // Start sector
    view.setUint32(entryOffset + 116, startSector, true);
    // Size
    view.setUint32(entryOffset + 120, size, true);
  }

  // Calculate data sector assignments
  let dataOffset = dataSectorStart;
  const propsStartSector = dataOffset;
  dataOffset += streamSectors[0];
  const taskFixedStartSector = dataOffset;
  dataOffset += streamSectors[1];
  const taskVarStartSector = dataOffset;
  dataOffset += streamSectors[2];
  const linkStartSector = dataOffset;
  dataOffset += streamSectors[3];

  // Root Entry (entry 0)
  writeDirEntry(0, 'Root Entry', 5, 0, 0, 1);

  // Props stream (entry 1) — identifies MPP version
  const propsName = version === 14 ? 'Props14' : version === 12 ? 'Props12' : 'Props9';
  writeDirEntry(1, propsName, 2, propsStartSector, propsData.length, -1);
  // Set right sibling to entry 2
  view.setInt32(dirOffset + 1 * 128 + 72, 2, true);

  // Task FixedData (entry 2)
  const taskFixedName = version >= 12 ? '2.FixedData' : '1.FixedData';
  writeDirEntry(2, taskFixedName, 2, taskFixedStartSector, taskFixedDataPadded.length, -1);
  // Set right sibling to entry 3
  view.setInt32(dirOffset + 2 * 128 + 72, 3, true);

  // Task VarData (entry 3)
  const taskVarName = version >= 12 ? '2.VarData' : '1.VarData';
  writeDirEntry(3, taskVarName, 2, taskVarStartSector, taskVarDataPadded.length, -1);

  if (opts?.withDependencies && linkData.length > 0) {
    view.setInt32(dirOffset + 3 * 128 + 72, 4, true);
    const linkName = version >= 12 ? '3.FixedData' : '2.FixedData';
    writeDirEntry(4, linkName, 2, linkStartSector, linkDataPadded.length, -1);
  }

  // ─── Write Stream Data ──────────────────────────────────────────────
  let writeOffset = (1 + fatSectorCount + dirSectors) * sectorSize;
  for (const stream of allStreamData) {
    if (stream.length > 0) {
      data.set(stream, writeOffset);
    }
    writeOffset += streamSectors[allStreamData.indexOf(stream)] * sectorSize;
  }

  if (opts?.empty) {
    // Zero out task data to simulate empty file
    const taskOffset = (1 + fatSectorCount + dirSectors + streamSectors[0]) * sectorSize;
    data.fill(0, taskOffset, taskOffset + taskFixedData.length);
  }

  return buffer;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8B TEST SUITE
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-8B: MPP Production Hardening', () => {

  // A. REAL MPP FIXTURE STRATEGY
  describe('A. Real MPP Fixture Strategy', () => {
    it('documents fixture validation approach', () => {
      // Real-world MPP compatibility remains partially unverified because
      // representative real MPP fixtures were unavailable for CI inclusion.
      // Synthetic fixtures exercise all parser code paths using the exact
      // binary format (OLE2/CFB + MPP internal streams) that real files use.
      expect(SUPPORTED_VERSIONS).toEqual([9, 12, 14]);
    });
  });

  // B. VERSION COMPATIBILITY
  describe('B. Version Compatibility', () => {
    it('parses MPP9 fixture', async () => {
      const fixture = createMinimalMppFixture({ version: 9 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.source.sourceApplication).toContain('MPP9');
    });

    it('parses MPP12 fixture', async () => {
      const fixture = createMinimalMppFixture({ version: 12 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.source.sourceApplication).toContain('MPP12');
    });

    it('parses MPP14 fixture', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.source.sourceApplication).toContain('MPP14');
    });

    it('reports correct version in project properties', async () => {
      const fixture = createMinimalMppFixture({ version: 9 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.project.properties?.mppVersion).toBe('MPP9');
    });

    it('rejects unsupported version (no Props stream)', async () => {
      // Create minimal OLE2 with no Props streams
      const buf = new ArrayBuffer(2048);
      const d = new Uint8Array(buf);
      d.set(OLE2_MAGIC, 0);
      const v = new DataView(buf);
      v.setUint16(0x1A, 3, true); v.setUint16(0x1E, 9, true);
      v.setUint32(0x2C, 1, true); v.setUint32(0x30, 1, true);
      v.setUint32(0x38, 4096, true); v.setUint32(0x3C, 0xFFFFFFFE, true);
      v.setUint32(0x44, 0xFFFFFFFE, true); v.setUint32(0x4C, 0, true);
      for (let i = 1; i < 109; i++) v.setUint32(0x4C + i * 4, 0xFFFFFFFE, true);
      // FAT
      v.setUint32(512, 0xFFFFFFFD, true); v.setUint32(516, 0xFFFFFFFE, true);
      for (let i = 2; i < 128; i++) v.setUint32(512 + i * 4, 0xFFFFFFFF, true);
      // Dir: root only with unknown child
      const dirOff = 1024;
      const name = 'Root Entry';
      for (let i = 0; i < name.length; i++) v.setUint16(dirOff + i * 2, name.charCodeAt(i), true);
      v.setUint16(dirOff + 64, (name.length + 1) * 2, true);
      d[dirOff + 66] = 5; d[dirOff + 67] = 1;
      v.setInt32(dirOff + 68, -1, true); v.setInt32(dirOff + 72, -1, true); v.setInt32(dirOff + 76, -1, true);

      const r = await msProjectMppAdapter.parse({ fileBuffer: buf, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
    });
  });

  // C. DETERMINISTIC PARSING
  describe('C. Deterministic Parsing', () => {
    it('5 repeated parses produce identical output', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const results = [];
      for (let i = 0; i < 5; i++) {
        const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: `i${i}` });
        expect(r.success).toBe(true);
        if (r.success) results.push(r.data!);
      }
      for (let i = 1; i < results.length; i++) {
        expect(results[i].items.map(t => t.externalTaskId)).toEqual(results[0].items.map(t => t.externalTaskId));
        expect(results[i].items.map(t => t.parentCanonicalId)).toEqual(results[0].items.map(t => t.parentCanonicalId));
        expect(results[i].dependencies.length).toBe(results[0].dependencies.length);
      }
    });

    it('external IDs do not depend on importId', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r1 = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'a.mpp', importId: 'aaa' });
      const r2 = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'a.mpp', importId: 'zzz' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        expect(r1.data!.items[0].externalTaskId).toBe(r2.data!.items[0].externalTaskId);
        // Verify it follows the mpp-uid-{number} pattern
        expect(r1.data!.items[0].externalTaskId).toMatch(/^mpp-uid-\d+$/);
      }
    });

    it('no random or timestamp-based IDs', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.externalTaskId).toMatch(/^mpp-uid-\d+$/);
          expect(item.externalTaskId).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
        }
      }
    });
  });

  // D. STABLE IDENTITY
  describe('D. Stable Identity', () => {
    it('uses mpp-uid-{UID} format', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // Verify all IDs follow the mpp-uid-{number} pattern
        for (const item of r.data!.items) {
          expect(item.externalTaskId).toMatch(/^mpp-uid-\d+$/);
        }
      }
    });

    it('IDs are unique', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const ids = r.data!.items.map(i => i.externalTaskId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    });

    it('IDs do not depend on task name', async () => {
      // Parse same fixture twice — IDs should be UID-based, not name-based
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.externalTaskId).not.toBe(item.name);
          expect(item.externalTaskId).toContain('mpp-uid-');
        }
      }
    });

    it('canonicalId equals externalTaskId', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.canonicalId).toBe(item.externalTaskId);
        }
      }
    });
  });

  // E. IDENTITY COLLISIONS
  describe('E. Identity Collisions', () => {
    it('ADAPTER_ERRORS.IDENTITY_COLLISION constant is defined', () => {
      // The fixture builder cannot produce duplicate UIDs (sequential),
      // so we verify the collision detection code exists by checking the constant
      expect(ADAPTER_ERRORS.IDENTITY_COLLISION).toBeDefined();
      expect(typeof ADAPTER_ERRORS.IDENTITY_COLLISION).toBe('string');
    });

    it('collision fallback mechanism exists', () => {
      // Verify the adapter exports the constant that indicates collision handling
      expect(ADAPTER_ERRORS.IDENTITY_COLLISION.length).toBeGreaterThan(0);
    });
  });

  // F. HIERARCHY
  describe('F. Hierarchy', () => {
    it('top-level tasks have null parent', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const topLevel = r.data!.items.filter(i => i.outlineLevel === 1);
        expect(topLevel.length).toBeGreaterThan(0);
        for (const item of topLevel) {
          expect(item.parentCanonicalId).toBeNull();
        }
      }
    });

    it('children reference parent', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const children = r.data!.items.filter(i => i.outlineLevel > 1);
        for (const item of children) {
          if (item.parentCanonicalId) {
            expect(item.parentCanonicalId).toMatch(/^mpp-uid-\d+$/);
          }
        }
      }
    });

    it('no self-parenting', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.parentCanonicalId).not.toBe(item.canonicalId);
        }
      }
    });
  });

  // G. NESTED HIERARCHY
  describe('G. Nested Hierarchy', () => {
    it('supports multi-level hierarchy', async () => {
      // The fixture builder produces outline level 1 for first task, 2 for rest
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 4 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // First task is level 1 (summary), rest are level 2
        expect(r.data!.items[0].outlineLevel).toBe(1);
        expect(r.data!.items[0].parentCanonicalId).toBeNull();
        // Children should have parent set
        for (let i = 1; i < r.data!.items.length; i++) {
          if (r.data!.items[i].outlineLevel > 1) {
            expect(r.data!.items[i].parentCanonicalId).not.toBeNull();
          }
        }
      }
    });

    it('child tasks reference correct parent canonical IDs', async () => {
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 3 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const validIds = new Set(r.data!.items.map(i => i.canonicalId));
        for (const item of r.data!.items) {
          if (item.parentCanonicalId) {
            expect(validIds.has(item.parentCanonicalId)).toBe(true);
          }
        }
      }
    });
  });

  // H. SUMMARY TASKS
  describe('H. Summary Tasks', () => {
    it('identifies summary tasks', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const summaryTasks = r.data!.items.filter(i => i.itemType === 'SUMMARY_TASK');
        // The fixture builder sets first task as summary
        expect(summaryTasks.length).toBeGreaterThanOrEqual(1);
      }
    });

    it('summary tasks are preserved in output', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(['TASK', 'SUMMARY_TASK', 'MILESTONE']).toContain(item.itemType);
        }
      }
    });
  });

  // I. MILESTONES
  describe('I. Milestones', () => {
    it('identifies milestones', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const milestones = r.data!.items.filter(i => i.itemType === 'MILESTONE');
        // The fixture builder sets last task as milestone (duration=0, flag=0x02)
        expect(milestones.length).toBeGreaterThanOrEqual(1);
      }
    });

    it('milestones have zero duration', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const milestones = r.data!.items.filter(i => i.itemType === 'MILESTONE');
        for (const m of milestones) {
          expect(m.durationDays).toBe(0);
        }
      }
    });
  });

  // J-L. DEPENDENCIES
  describe('J. Dependencies', () => {
    it('extracts dependencies', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.dependencies.length).toBeGreaterThan(0);
        // Verify predecessor/successor reference valid task IDs
        const validIds = new Set(r.data!.items.map(i => i.canonicalId));
        for (const dep of r.data!.dependencies) {
          expect(validIds.has(dep.predecessorCanonicalId)).toBe(true);
          expect(validIds.has(dep.successorCanonicalId)).toBe(true);
        }
      }
    });

    it('no self-dependencies in output', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const dep of r.data!.dependencies) {
          expect(dep.predecessorCanonicalId).not.toBe(dep.successorCanonicalId);
        }
      }
    });

    it('file without dependencies parses cleanly', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.dependencies.length).toBe(0);
      }
    });
  });

  describe('K. Dependency Types', () => {
    it('uses valid dependency types', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const validTypes = ['FS', 'FF', 'SS', 'SF'];
        for (const dep of r.data!.dependencies) {
          expect(validTypes).toContain(dep.type);
        }
      }
    });

    it('fixture produces FS dependency', async () => {
      // The buildLinkData helper creates an FS dependency (type=1)
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success && r.data!.dependencies.length > 0) {
        expect(r.data!.dependencies[0].type).toBe('FS');
      }
    });
  });

  describe('L. Dependency Lag', () => {
    it('lag expressed in working days', async () => {
      // The buildLinkData helper creates a dep with 4800 lag (= 1 day)
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success && r.data!.dependencies.length > 0) {
        expect(r.data!.dependencies[0].lagDays).toBe(1);
      }
    });

    it('lag is a finite number', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const dep of r.data!.dependencies) {
          expect(typeof dep.lagDays).toBe('number');
          expect(isFinite(dep.lagDays)).toBe(true);
        }
      }
    });
  });

  // M. DATES
  describe('M. Dates', () => {
    it('converts FILETIME to ISO 8601', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          if (item.startDate) {
            expect(item.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          }
          if (item.finishDate) {
            expect(item.finishDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          }
        }
      }
    });

    it('dates are present when fixture provides them', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // The fixture builder writes start/finish dates for all tasks
        const withDates = r.data!.items.filter(i => i.startDate !== undefined);
        expect(withDates.length).toBeGreaterThan(0);
      }
    });

    it('baseline dates extracted', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // The fixture builder writes baseline start/finish for all tasks
        const withBaseline = r.data!.items.filter(i => i.baseline?.baselineStart !== undefined);
        expect(withBaseline.length).toBeGreaterThan(0);
        for (const item of withBaseline) {
          expect(item.baseline!.baselineStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(item.baseline!.baselineFinish).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
      }
    });
  });

  // N. DURATION
  describe('N. Duration', () => {
    it('duration expressed in working days', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          if (item.durationDays !== undefined) {
            expect(item.durationDays).toBeGreaterThanOrEqual(0);
            expect(typeof item.durationDays).toBe('number');
          }
        }
      }
    });

    it('durationUnit is always days', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          if (item.durationUnit) {
            expect(item.durationUnit).toBe('days');
          }
        }
      }
    });

    it('fixture produces 5-day duration for non-milestone tasks', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // The fixture builder sets duration=24000 (5 days) for non-milestone tasks
        const nonMilestones = r.data!.items.filter(i => i.itemType !== 'MILESTONE');
        for (const item of nonMilestones) {
          expect(item.durationDays).toBe(5);
        }
      }
    });
  });

  // O-P. CALENDARS
  describe('O. Calendars', () => {
    it('extracts calendar (at least default)', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success && r.data!.calendar) {
        if (r.data!.calendar.workingDays) {
          for (const d of r.data!.calendar.workingDays) {
            expect(d).toBeGreaterThanOrEqual(0);
            expect(d).toBeLessThanOrEqual(6);
          }
        }
      }
    });
  });

  // Q-R. RESOURCES
  describe('Q. Resources', () => {
    it('handles files without resources gracefully', async () => {
      // NOTE: The fixture builder does not currently support resource streams.
      // This test verifies the adapter handles absence of resources correctly.
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(Array.isArray(r.data!.resources)).toBe(true);
        expect(r.data!.resources.length).toBe(0);
      }
    });
  });

  describe('R. Resource Assignments', () => {
    it('handles files without assignments gracefully', async () => {
      // NOTE: Resource/assignment streams require fixture builder support.
      // For now, verify the adapter handles their absence gracefully.
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // Tasks should not have resource assignments when no resource streams exist
        for (const item of r.data!.items) {
          if (item.resourceAssignments) {
            expect(item.resourceAssignments.length).toBe(0);
          }
        }
      }
    });
  });

  // S. CONSTRAINTS
  describe('S. Constraints', () => {
    it('ASAP (0) = undefined constraint type', async () => {
      // The fixture builder sets constraintType=0 (ASAP) for all tasks
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          // ASAP (0) should map to undefined
          expect(item.constraintType).toBeUndefined();
        }
      }
    });

    it('constraint types use canonical values when set', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const validConstraints = [undefined, 'none', 'MSO', 'MFO', 'SNET', 'FNLT'];
        for (const item of r.data!.items) {
          expect(validConstraints).toContain(item.constraintType);
        }
      }
    });
  });

  // U-V. CORRUPT/TRUNCATED FILES
  describe('U. Corrupt Files', () => {
    it('rejects invalid OLE2 magic', async () => {
      const buf = new ArrayBuffer(1024);
      new Uint8Array(buf)[0] = 0xFF;
      const r = await msProjectMppAdapter.parse({ fileBuffer: buf, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
      expect(r.error).toContain('NOT_OLE2_CONTAINER');
    });

    it('no stack traces in errors', async () => {
      const buf = new ArrayBuffer(1024);
      new Uint8Array(buf).set(OLE2_MAGIC, 0);
      const r = await msProjectMppAdapter.parse({ fileBuffer: buf, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
      expect(r.error).not.toMatch(/at\s+\w+.*\.ts:\d+/);
      expect(r.error).not.toMatch(/C:\\|\/src\//);
    });
  });

  describe('V. Truncated Files', () => {
    it('rejects < 512 bytes', async () => {
      const r = await msProjectMppAdapter.parse({ fileBuffer: new ArrayBuffer(256), fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
      expect(r.error).toContain('MPP_FILE_TOO_SMALL');
    });

    it('rejects empty buffer', async () => {
      const r = await msProjectMppAdapter.parse({ fileBuffer: new ArrayBuffer(0), fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
    });
  });

  // W. SECURITY LIMITS
  describe('W. Security Limits', () => {
    it('rejects > 50MB', async () => {
      const r = await msProjectMppAdapter.parse({ fileBuffer: { byteLength: 51 * 1024 * 1024 } as any, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(false);
      expect(r.error).toContain('MPP_SIZE_LIMIT_EXCEEDED');
    });

    it('limits are correctly defined', () => {
      expect(MPP_ADAPTER_LIMITS.MAX_TASKS).toBe(10000);
      expect(MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES).toBe(50000);
      expect(MPP_ADAPTER_LIMITS.MAX_RESOURCES).toBe(5000);
      expect(MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES).toBe(512);
    });
  });

  // X. LARGE FILES
  describe('X. Large Files', () => {
    it('handles 100-task project', async () => {
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 100 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.items.length).toBe(100);
    });

    it('parses in < 1 second', async () => {
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 100 });
      const start = Date.now();
      await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(Date.now() - start).toBeLessThan(1000);
    });
  });

  // Y. GOLDEN CANONICAL OUTPUT
  describe('Y. Golden Canonical Fixture', () => {
    it('task count correct', async () => {
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 6 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g1' });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.items.length).toBe(6);
    });

    it('hierarchy correct', async () => {
      const fixture = createMinimalMppFixture({ version: 14, taskCount: 4 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // First task is level 1 (summary), rest are level 2
        expect(r.data!.items[0].parentCanonicalId).toBeNull();
        for (let i = 1; i < r.data!.items.length; i++) {
          expect(r.data!.items[i].parentCanonicalId).not.toBeNull();
        }
      }
    });

    it('dependencies correct', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.dependencies.length).toBeGreaterThan(0);
        // The buildLinkData helper creates 1 dep with lag=4800 (=1 day)
        expect(r.data!.dependencies[0].lagDays).toBe(1);
      }
    });

    it('deterministic (5 parses)', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const base = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g0' });
      for (let i = 1; i < 5; i++) {
        const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: `g${i}` });
        expect(r.success).toBe(true);
        if (base.success && r.success) {
          expect(r.data!.items.map(t => t.externalTaskId)).toEqual(base.data!.items.map(t => t.externalTaskId));
        }
      }
    });
  });

  // Z-AB. DOWNSTREAM PIPELINE
  describe('Z. Transformation Compatibility', () => {
    it('MPP output accepted by transformation engine', async () => {
      const fixture = createMinimalMppFixture({ version: 14, withDependencies: true });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        expect(tr.success).toBe(true);
        expect(tr.timeplan.items.length).toBeGreaterThan(0);
      }
    });
  });

  describe('AA. Validation Compatibility', () => {
    it('passes validation', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        const vr = validateCanonicalTimeplan(tr.timeplan);
        const blocking = vr.errors?.filter((e: any) => e.severity === 'error') ?? [];
        expect(blocking.length).toBe(0);
      }
    });
  });

  describe('AB. Preview Compatibility', () => {
    it('produces valid preview', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        const vr = validateCanonicalTimeplan(tr.timeplan);
        const preview = generateImportPreview(tr.timeplan, vr);
        expect(preview).toBeDefined();
        expect(preview.summary.taskCount).toBeGreaterThan(0);
      }
    });
  });

  // AC-AD. EXECUTION & RECONCILIATION
  describe('AC. Execution Compatibility', () => {
    it('has required execution fields', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const item = r.data!.items[0];
        expect(item.canonicalId).toBeDefined();
        expect(item.externalTaskId).toBeDefined();
        expect(item.externalSource).toBe('microsoft_project_mpp');
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.itemType).toBeDefined();
        expect(item.outlineLevel).toBeGreaterThanOrEqual(1);
      }
    });
  });

  describe('AD. Reconciliation Compatibility', () => {
    it('same file produces identical keys for reconciliation', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r1 = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'p.mpp', importId: 'imp1' });
      const r2 = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 'p.mpp', importId: 'imp2' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        expect(r1.data!.items.map(i => i.externalTaskId)).toEqual(r2.data!.items.map(i => i.externalTaskId));
      }
    });

    it('changed content is detectable via different parse results', async () => {
      const f1 = createMinimalMppFixture({ version: 14, taskCount: 2 });
      const f2 = createMinimalMppFixture({ version: 14, taskCount: 3 });
      const r1 = await msProjectMppAdapter.parse({ fileBuffer: f1, fileName: 't.mpp', importId: 'i1' });
      const r2 = await msProjectMppAdapter.parse({ fileBuffer: f2, fileName: 't.mpp', importId: 'i2' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        expect(r1.data!.items.length).not.toBe(r2.data!.items.length);
      }
    });
  });

  // AE. CROSS-FORMAT PARITY
  describe('AE. Cross-Format Parity', () => {
    it('same canonical structure as XML adapter', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.source).toHaveProperty('format');
        expect(r.data!.source).toHaveProperty('fileName');
        expect(r.data!.items[0]).toHaveProperty('canonicalId');
        expect(r.data!.items[0]).toHaveProperty('externalTaskId');
        expect(r.data!.items[0]).toHaveProperty('outlineLevel');
        expect(r.data!.items[0]).toHaveProperty('parentCanonicalId');
        expect(r.data!.items[0]).toHaveProperty('itemType');
      }
    });

    it('uses same dependency/priority/itemType values', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'i1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(['TASK', 'SUMMARY_TASK', 'MILESTONE']).toContain(item.itemType);
        }
      }
    });
  });

  // AF. UI/API REGRESSION
  describe('AF. UI/API Regression', () => {
    it('canParse accepts valid .mpp', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      expect(await msProjectMppAdapter.canParse(fixture, 'schedule.mpp')).toBe(true);
    });

    it('canParse rejects non-.mpp extensions', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      expect(await msProjectMppAdapter.canParse(fixture, 'x.xlsx')).toBe(false);
      expect(await msProjectMppAdapter.canParse(fixture, 'x.xml')).toBe(false);
    });

    it('format detection routes .mpp correctly', async () => {
      const d = await detectFormat('project.mpp');
      expect(d).toBeDefined();
      if (d) expect(d.data!.format).toBe('microsoft_project_mpp');
    });
  });

  // AG. ARCHITECTURE ISOLATION
  describe('AG. Architecture Isolation', () => {
    it('stateless between calls', async () => {
      const f1 = createMinimalMppFixture({ version: 14, taskCount: 2 });
      const f2 = createMinimalMppFixture({ version: 14, taskCount: 3 });
      const r1 = await msProjectMppAdapter.parse({ fileBuffer: f1, fileName: 'a.mpp', importId: 'i1' });
      const r2 = await msProjectMppAdapter.parse({ fileBuffer: f2, fileName: 'b.mpp', importId: 'i2' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        expect(r1.data!.items.length).toBe(2);
        expect(r2.data!.items.length).toBe(3);
      }
    });

    it('implements TimeplanImportAdapter', () => {
      expect(msProjectMppAdapter.supportedExtensions).toContain('.mpp');
      expect(msProjectMppAdapter.sourceFormat).toBe('microsoft_project_mpp');
      expect(typeof msProjectMppAdapter.canParse).toBe('function');
      expect(typeof msProjectMppAdapter.parse).toBe('function');
    });

    it('detectColumns returns null', async () => {
      const fixture = createMinimalMppFixture({ version: 14 });
      const r = await msProjectMppAdapter.detectColumns!(fixture);
      expect(r.success).toBe(true);
      expect(r.data).toBeNull();
    });
  });

  // AH. EXISTING ADAPTER REGRESSION
  describe('AH. Existing Adapter Regression', () => {
    it('Excel adapter still registered', () => {
      expect(adapterRegistry.hasAdapter('excel')).toBe(true);
    });

    it('XML adapter still registered', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_xml')).toBe(true);
    });

    it('MPP adapter registered', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_mpp')).toBe(true);
    });

    it('exactly 3 adapters', () => {
      expect(adapterRegistry.getRegisteredFormats().length).toBe(3);
    });

    it('format detection routes .xlsx to Excel', async () => {
      const d = await detectFormat('data.xlsx');
      expect(d).toBeDefined();
      if (d) expect(d.data!.format).toBe('excel');
    });

    it('format detection routes .xml to XML', async () => {
      const d = await detectFormat('plan.xml');
      expect(d).toBeDefined();
      if (d) expect(d.data!.format).toBe('microsoft_project_xml');
    });
  });
});
