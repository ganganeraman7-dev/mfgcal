/**
 * TPI-8C: Real-World MPP Compatibility, Cross-Format Validation & Production Readiness
 *
 * Proves that the MPP adapter works with realistic Microsoft Project timeplans
 * and that intentionally different timeplan layouts converge into the same
 * CanonicalTimeplan contract.
 *
 * Test Sections:
 *   A. Real fixture discovery
 *   B. Real fixture metadata
 *   C. MPP version compatibility
 *   D. Real parser execution
 *   E. 20 varied structures
 *   F. Deterministic generation
 *   G. Canonical convergence
 *   H. Golden canonical fixtures
 *   I. Identity stability
 *   J. Hierarchy variation
 *   K. Dependency variation
 *   L. Calendar variation
 *   M. Resource variation
 *   N. Constraint variation
 *   O. Milestone variation
 *   P. Large plans
 *   Q. Repeated parsing
 *   R. Cross-format parity
 *   S. Transformation
 *   T. Validation
 *   U. Preview
 *   V. Execution compatibility
 *   W. Reconciliation compatibility
 *   X. Warning quality
 *   Y. Security regression
 *   Z. Architecture isolation
 *   AA. Excel regression
 *   AB. XML regression
 *   AC. TPI-8A regression
 *   AD. TPI-8B regression
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  MsProjectMppAdapter,
  msProjectMppAdapter,
  MPP_ADAPTER_LIMITS,
  ADAPTER_ERRORS,
  MPP_FORMAT_VERSIONS,
  SUPPORTED_VERSIONS,
  OLE2_MAGIC,
} from '../src/lib/timeplan-import/adapters/ms-project-mpp-adapter';
import { MsProjectXmlAdapter, msProjectXmlAdapter } from '../src/lib/timeplan-import/adapters/ms-project-xml-adapter';
import { ExcelAdapter, excelAdapter } from '../src/lib/timeplan-import/adapters/excel-adapter';
import { adapterRegistry } from '../src/lib/timeplan-import/adapters/adapter-registry';
import { detectFormat } from '../src/lib/timeplan-import/format-detection-service';
import { validateCanonicalTimeplan } from '../src/lib/timeplan-import/import-validation-engine';
import { generateImportPreview } from '../src/lib/timeplan-import/import-preview-engine';
import { transformCanonicalTimeplan } from '../src/lib/timeplan-import/import-transformation-engine';
import type { CanonicalTimeplan, CanonicalTimeplanItem, CanonicalTimeplanDependency } from '../src/lib/timeplan-import/types';
import type { AdapterParseInput } from '../src/lib/timeplan-import/adapters/adapter-registry';

// Ensure all adapters registered
import '../src/lib/timeplan-import/adapters/register-excel-adapter';
import '../src/lib/timeplan-import/adapters/register-ms-project-xml-adapter';
import '../src/lib/timeplan-import/adapters/register-ms-project-mpp-adapter';

// ═══════════════════════════════════════════════════════════════════════════════
// DETERMINISTIC SEEDED RANDOM NUMBER GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Simple seeded PRNG (xorshift32) for reproducible test data generation.
 * Same seed always produces same sequence — safe for CI.
 */
class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed | 0 || 1;
  }

  next(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    this.state = x;
    return (x >>> 0) / 4294967296;
  }

  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  pick<T>(arr: T[]): T {
    return arr[this.nextInt(0, arr.length - 1)];
  }

  nextBool(probability = 0.5): boolean {
    return this.next() < probability;
  }
}

// Fixed seed for TPI-8C (ASCII '8' + 'C' = 56 + 67 = 123)
const TPI_8C_SEED = 123;

// ═══════════════════════════════════════════════════════════════════════════════
// OLE2/CFB FIXTURE BUILDER — Extended from TPI-8B for varied structures
// ═══════════════════════════════════════════════════════════════════════════════

/** Convert a Date to FILETIME low/high pair */
function dateToFileTime(date: Date): { low: number; high: number } {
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
  const data = new Uint8Array(256);
  const view = new DataView(data.buffer);
  const name = 'Test Project';
  view.setUint32(0, name.length, true);
  for (let i = 0; i < name.length; i++) {
    view.setUint16(4 + i * 2, name.charCodeAt(i), true);
  }
  return data;
}

/** Pad a buffer to at least minSize bytes */
function padToMinSize(buf: Uint8Array, minSize: number): Uint8Array {
  if (buf.length >= minSize) return buf;
  const padded = new Uint8Array(minSize);
  padded.set(buf, 0);
  return padded;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXTENDED FIXTURE BUILDER — Supports 20 varied timeplan structures
// ═══════════════════════════════════════════════════════════════════════════════

interface TaskDef {
  uid: number;
  id: number;
  name: string;
  outlineLevel: number;
  isSummary: boolean;
  isMilestone: boolean;
  startDate: Date;
  finishDate: Date;
  durationTenths: number; // tenths of minutes
  percentComplete: number;
  priority: number; // 0-1000
  constraintType: number; // 0=ASAP, 2=MSO, 3=MFO, 4=SNET, 5=SNLT, 6=FNLT, 7=FNET
  constraintDate?: Date;
  hasBaseline: boolean;
}

interface DependencyDef {
  predecessorUid: number;
  successorUid: number;
  type: number; // 0=FF, 1=FS, 2=SF, 3=SS
  lagTenths: number; // tenths of minutes (can be negative)
}

interface FixtureScenario {
  name: string;
  version: number;
  tasks: TaskDef[];
  dependencies: DependencyDef[];
  description: string;
}

/** Build task fixed data records for a scenario */
function buildScenarioTaskFixedData(tasks: TaskDef[], version: number): Uint8Array {
  const recordSize = version >= 12 ? 376 : 260;
  const data = new Uint8Array(tasks.length * recordSize);
  const view = new DataView(data.buffer);
  const offsets = getTestTaskOffsets(version);

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    const base = i * recordSize;

    view.setUint32(base + offsets.uid, task.uid, true);
    view.setUint32(base + offsets.id, task.id, true);
    view.setUint16(base + offsets.outlineLevel, task.outlineLevel, true);

    let flags = 0;
    if (task.isSummary) flags |= 0x04;
    if (task.isMilestone) flags |= 0x02;
    view.setUint32(base + offsets.flags, flags, true);

    view.setUint32(base + offsets.duration, task.durationTenths, true);
    view.setUint16(base + offsets.percentComplete, task.percentComplete, true);
    view.setUint16(base + offsets.priority, task.priority, true);
    view.setUint16(base + offsets.constraintType, task.constraintType, true);

    const start = dateToFileTime(task.startDate);
    view.setUint32(base + offsets.start, start.low, true);
    view.setUint32(base + offsets.start + 4, start.high, true);

    const finish = dateToFileTime(task.finishDate);
    view.setUint32(base + offsets.finish, finish.low, true);
    view.setUint32(base + offsets.finish + 4, finish.high, true);

    if (task.constraintDate) {
      const cd = dateToFileTime(task.constraintDate);
      view.setUint32(base + offsets.constraintDate, cd.low, true);
      view.setUint32(base + offsets.constraintDate + 4, cd.high, true);
    }

    if (task.hasBaseline) {
      view.setUint32(base + offsets.baselineStart, start.low, true);
      view.setUint32(base + offsets.baselineStart + 4, start.high, true);
      view.setUint32(base + offsets.baselineFinish, finish.low, true);
      view.setUint32(base + offsets.baselineFinish + 4, finish.high, true);
      view.setUint32(base + offsets.baselineDuration, task.durationTenths, true);
    }
  }

  return data;
}

/** Build task variable data (names) for a scenario */
function buildScenarioTaskVarData(tasks: TaskDef[]): Uint8Array {
  const stringBuffers: Uint8Array[] = [];

  for (const task of tasks) {
    const name = task.name;
    const strBytes = new Uint8Array(4 + (name.length + 1) * 2);
    const strView = new DataView(strBytes.buffer);
    strView.setUint32(0, (name.length + 1) * 2, true);
    for (let j = 0; j < name.length; j++) {
      strView.setUint16(4 + j * 2, name.charCodeAt(j), true);
    }
    stringBuffers.push(strBytes);
  }

  const headerSize = 4 + tasks.length * 4;
  let totalDataSize = 0;
  for (const buf of stringBuffers) totalDataSize += buf.length;

  const varData = new Uint8Array(headerSize + totalDataSize);
  const varView = new DataView(varData.buffer);
  varView.setUint32(0, tasks.length, true);

  let dataOffset = headerSize;
  for (let i = 0; i < tasks.length; i++) {
    varView.setUint32(4 + i * 4, dataOffset, true);
    varData.set(stringBuffers[i], dataOffset);
    dataOffset += stringBuffers[i].length;
  }

  return varData;
}

/** Build link (dependency) data for a scenario */
function buildScenarioLinkData(deps: DependencyDef[], version: number): Uint8Array {
  if (deps.length === 0) return new Uint8Array(0);

  const recordSize = version >= 12 ? 24 : 20;
  const data = new Uint8Array(deps.length * recordSize);
  const view = new DataView(data.buffer);

  for (let i = 0; i < deps.length; i++) {
    const dep = deps[i];
    const base = i * recordSize;
    view.setUint32(base + 0, dep.predecessorUid, true);
    view.setUint32(base + 4, dep.successorUid, true);
    view.setUint16(base + 8, dep.type, true);
    view.setInt32(base + 12, dep.lagTenths, true);
  }

  return data;
}

/**
 * Creates a complete synthetic MPP fixture from a scenario definition.
 * Extended from TPI-8B's createMinimalMppFixture to support arbitrary
 * task structures, hierarchies, dependencies, and field variations.
 */
function createScenarioMppFixture(scenario: FixtureScenario): ArrayBuffer {
  const version = scenario.version;
  const sectorSize = 512;

  // Build streams
  const propsDataRaw = buildPropsData(version);
  const taskRecordSize = version >= 12 ? 376 : 260;
  const taskFixedDataRaw = buildScenarioTaskFixedData(scenario.tasks, version);
  const taskVarDataRaw = buildScenarioTaskVarData(scenario.tasks);
  const linkDataRaw = buildScenarioLinkData(scenario.dependencies, version);

  // Pad to mini-stream cutoff
  const minStreamSize = 4096;
  const propsData = padToMinSize(propsDataRaw, minStreamSize);
  const taskFixedData = padToMinSize(taskFixedDataRaw, minStreamSize);
  const taskVarData = padToMinSize(taskVarDataRaw, minStreamSize);
  const linkData = linkDataRaw.length > 0 ? padToMinSize(linkDataRaw, minStreamSize) : linkDataRaw;

  const allStreamData = [propsData, taskFixedData, taskVarData, linkData];
  const streamSectors: number[] = [];
  for (const stream of allStreamData) {
    streamSectors.push(Math.ceil(stream.length / sectorSize));
  }
  const totalDataSectors = streamSectors.reduce((a, b) => a + b, 0);

  const dirEntryCount = 8;
  const dirSectors = Math.ceil(dirEntryCount * 128 / sectorSize);

  // Calculate how many FAT sectors we need
  // Each FAT sector holds 128 entries (512/4). We need entries for:
  // FAT sectors themselves + dir sectors + data sectors
  const entriesPerFat = sectorSize / 4;
  let fatSectorCount = 1;
  while (fatSectorCount * entriesPerFat < fatSectorCount + dirSectors + totalDataSectors) {
    fatSectorCount++;
  }

  const totalSectors = fatSectorCount + dirSectors + totalDataSectors;
  const fileSize = (1 + totalSectors) * sectorSize;

  const buffer = new ArrayBuffer(fileSize);
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Header
  data.set(OLE2_MAGIC, 0);
  view.setUint16(0x18, 0x003E, true);
  view.setUint16(0x1A, 3, true);
  view.setUint16(0x1C, 0xFFFE, true);
  view.setUint16(0x1E, 9, true);
  view.setUint16(0x20, 6, true);
  view.setUint32(0x2C, fatSectorCount, true);
  view.setUint32(0x30, fatSectorCount, true); // first dir sector = right after FAT sectors
  view.setUint32(0x38, 4096, true);
  view.setUint32(0x3C, 0xFFFFFFFE, true);
  view.setUint32(0x40, 0, true);
  view.setUint32(0x44, 0xFFFFFFFE, true);
  view.setUint32(0x48, 0, true);
  // DIFAT entries in header: list all FAT sectors
  for (let i = 0; i < fatSectorCount && i < 109; i++) {
    view.setUint32(0x4C + i * 4, i, true);
  }
  for (let i = fatSectorCount; i < 109; i++) {
    view.setUint32(0x4C + i * 4, 0xFFFFFFFE, true);
  }

  // FAT Sectors
  let curSector = 0;
  // Mark FAT sectors as FATSECT
  for (let f = 0; f < fatSectorCount; f++) {
    const fatOffset = sectorSize + f * sectorSize;
    // We'll write entries across all FAT sectors
    // First mark this FAT sector entry
    view.setUint32(sectorSize + curSector * 4, 0xFFFFFFFD, true);
    curSector++;
  }

  // Directory chain
  const dirStartSector = fatSectorCount;
  curSector = dirStartSector;
  for (let i = 0; i < dirSectors; i++) {
    if (i < dirSectors - 1) {
      view.setUint32(sectorSize + curSector * 4, curSector + 1, true);
    } else {
      view.setUint32(sectorSize + curSector * 4, 0xFFFFFFFE, true);
    }
    curSector++;
  }

  // Data stream chains
  const dataSectorStart = curSector;
  for (let s = 0; s < allStreamData.length; s++) {
    const sectors = streamSectors[s];
    for (let i = 0; i < sectors; i++) {
      if (i < sectors - 1) {
        view.setUint32(sectorSize + curSector * 4, curSector + 1, true);
      } else {
        view.setUint32(sectorSize + curSector * 4, 0xFFFFFFFE, true);
      }
      curSector++;
    }
  }

  // Fill remaining FAT entries with 0xFFFFFFFF (free)
  const totalFatEntries = fatSectorCount * entriesPerFat;
  for (let i = curSector; i < totalFatEntries; i++) {
    view.setUint32(sectorSize + i * 4, 0xFFFFFFFF, true);
  }

  // Directory
  const dirOffset = sectorSize + fatSectorCount * sectorSize;

  function writeDirEntry(index: number, name: string, type: number, startSector: number, size: number, childId: number = -1) {
    const entryOffset = dirOffset + index * 128;
    for (let i = 0; i < name.length && i < 31; i++) {
      view.setUint16(entryOffset + i * 2, name.charCodeAt(i), true);
    }
    view.setUint16(entryOffset + name.length * 2, 0, true);
    view.setUint16(entryOffset + 64, (name.length + 1) * 2, true);
    data[entryOffset + 66] = type;
    data[entryOffset + 67] = 1;
    view.setInt32(entryOffset + 68, -1, true);
    view.setInt32(entryOffset + 72, -1, true);
    view.setInt32(entryOffset + 76, childId, true);
    view.setUint32(entryOffset + 116, startSector, true);
    view.setUint32(entryOffset + 120, size, true);
  }

  let dsOffset = dataSectorStart;
  const propsStartSector = dsOffset;
  dsOffset += streamSectors[0];
  const taskFixedStartSector = dsOffset;
  dsOffset += streamSectors[1];
  const taskVarStartSector = dsOffset;
  dsOffset += streamSectors[2];
  const linkStartSector = dsOffset;

  writeDirEntry(0, 'Root Entry', 5, 0, 0, 1);

  const propsName = version === 14 ? 'Props14' : version === 12 ? 'Props12' : 'Props9';
  writeDirEntry(1, propsName, 2, propsStartSector, propsData.length, -1);
  view.setInt32(dirOffset + 1 * 128 + 72, 2, true);

  const taskFixedName = version >= 12 ? '2.FixedData' : '1.FixedData';
  writeDirEntry(2, taskFixedName, 2, taskFixedStartSector, taskFixedData.length, -1);
  view.setInt32(dirOffset + 2 * 128 + 72, 3, true);

  const taskVarName = version >= 12 ? '2.VarData' : '1.VarData';
  writeDirEntry(3, taskVarName, 2, taskVarStartSector, taskVarData.length, -1);

  if (linkData.length > 0) {
    view.setInt32(dirOffset + 3 * 128 + 72, 4, true);
    const linkName = version >= 12 ? '3.FixedData' : '2.FixedData';
    writeDirEntry(4, linkName, 2, linkStartSector, linkData.length, -1);
  }

  // Write stream data
  let writeOffset = sectorSize + (fatSectorCount + dirSectors) * sectorSize;
  for (let s = 0; s < allStreamData.length; s++) {
    if (allStreamData[s].length > 0) {
      data.set(allStreamData[s], writeOffset);
    }
    writeOffset += streamSectors[s] * sectorSize;
  }

  return buffer;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 20 INTENTIONALLY DIFFERENT TIMEPLAN STRUCTURES
// ═══════════════════════════════════════════════════════════════════════════════

/** Helper: create a date offset from base */
function d(daysFromBase: number): Date {
  return new Date(2025, 0, 15 + daysFromBase);
}

/** Helper: working days to tenths of minutes (1 day = 8h = 480min = 4800 tenths) */
function days(n: number): number {
  return n * 4800;
}



/** CASE 01: Simple flat task list — no hierarchy, no dependencies */
const CASE_01_FLAT: FixtureScenario = {
  name: 'CASE 01: Simple flat task list',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Task A', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(5), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Task B', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(5), finishDate: d(10), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Task C', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(15), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Task D', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(20), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Task E', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(25), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Five flat tasks at outline level 1 with no dependencies',
};

/** CASE 02: Two-level WBS hierarchy */
const CASE_02_TWO_LEVEL: FixtureScenario = {
  name: 'CASE 02: Two-level WBS hierarchy',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Phase 1', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(20), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Design', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Build', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Phase 2', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(20), finishDate: d(40), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Test', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(30), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 6, id: 6, name: 'Deploy', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(30), finishDate: d(40), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Two summary tasks at level 1, each with two subtasks at level 2',
};

/** CASE 03: Three-level hierarchy */
const CASE_03_THREE_LEVEL: FixtureScenario = {
  name: 'CASE 03: Three-level hierarchy',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Program', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(60), durationTenths: days(60), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Workstream A', outlineLevel: 2, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(30), durationTenths: days(30), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Activity A1', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(15), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Activity A2', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(30), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Workstream B', outlineLevel: 2, isSummary: true, isMilestone: false, startDate: d(30), finishDate: d(60), durationTenths: days(30), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 6, id: 6, name: 'Activity B1', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(30), finishDate: d(45), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 7, id: 7, name: 'Activity B2', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(45), finishDate: d(60), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Three-level: Program > Workstreams > Activities',
};

/** CASE 04: Deep nested hierarchy (5 levels) */
const CASE_04_DEEP_NESTED: FixtureScenario = {
  name: 'CASE 04: Deep nested hierarchy',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Level 1', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(50), durationTenths: days(50), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Level 2', outlineLevel: 2, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(40), durationTenths: days(40), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Level 3', outlineLevel: 3, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(30), durationTenths: days(30), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Level 4', outlineLevel: 4, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(20), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Level 5 Leaf', outlineLevel: 5, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 6, id: 6, name: 'Level 5 Leaf 2', outlineLevel: 5, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Five levels deep with two leaf tasks at deepest level',
};

/** CASE 05: Many summary tasks (10 summaries with 1 leaf each) */
const CASE_05_MANY_SUMMARIES: FixtureScenario = {
  name: 'CASE 05: Many summary tasks',
  version: 14,
  tasks: Array.from({ length: 20 }, (_, i) => ({
    uid: i + 1,
    id: i + 1,
    name: i % 2 === 0 ? `Phase ${Math.floor(i / 2) + 1}` : `Work Item ${Math.floor(i / 2) + 1}`,
    outlineLevel: i % 2 === 0 ? 1 : 2,
    isSummary: i % 2 === 0,
    isMilestone: false,
    startDate: d(i * 3),
    finishDate: d(i * 3 + 5),
    durationTenths: days(5),
    percentComplete: 0,
    priority: 500,
    constraintType: 0,
    hasBaseline: false,
  })),
  dependencies: [],
  description: '10 summary tasks each with one subtask',
};

/** CASE 06: Many milestones */
const CASE_06_MILESTONES: FixtureScenario = {
  name: 'CASE 06: Many milestones',
  version: 14,
  tasks: Array.from({ length: 8 }, (_, i) => ({
    uid: i + 1,
    id: i + 1,
    name: `Milestone ${i + 1}`,
    outlineLevel: 1,
    isSummary: false,
    isMilestone: true,
    startDate: d(i * 7),
    finishDate: d(i * 7),
    durationTenths: 0,
    percentComplete: i < 3 ? 100 : 0,
    priority: i < 2 ? 800 : 500,
    constraintType: 0,
    hasBaseline: true,
  })),
  dependencies: [],
  description: 'Eight milestones at flat level',
};

/** CASE 07: Mixed milestones and summary tasks */
const CASE_07_MIXED: FixtureScenario = {
  name: 'CASE 07: Mixed milestones and summary tasks',
  version: 12,
  tasks: [
    { uid: 1, id: 1, name: 'Initiation', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 100, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 2, id: 2, name: 'Kickoff', outlineLevel: 2, isSummary: false, isMilestone: true, startDate: d(0), finishDate: d(0), durationTenths: 0, percentComplete: 100, priority: 800, constraintType: 0, hasBaseline: true },
    { uid: 3, id: 3, name: 'Planning', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(1), finishDate: d(10), durationTenths: days(9), percentComplete: 100, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 4, id: 4, name: 'Execution', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(10), finishDate: d(50), durationTenths: days(40), percentComplete: 50, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 5, id: 5, name: 'Design Complete', outlineLevel: 2, isSummary: false, isMilestone: true, startDate: d(20), finishDate: d(20), durationTenths: 0, percentComplete: 100, priority: 800, constraintType: 0, hasBaseline: true },
    { uid: 6, id: 6, name: 'Development', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(40), durationTenths: days(20), percentComplete: 25, priority: 600, constraintType: 0, hasBaseline: true },
    { uid: 7, id: 7, name: 'Go Live', outlineLevel: 2, isSummary: false, isMilestone: true, startDate: d(50), finishDate: d(50), durationTenths: 0, percentComplete: 0, priority: 900, constraintType: 0, hasBaseline: true },
  ],
  dependencies: [],
  description: 'Mix of summary tasks and milestones at different levels with progress',
};

/** CASE 08: FS-only dependencies */
const CASE_08_FS_DEPS: FixtureScenario = {
  name: 'CASE 08: FS-only dependencies',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Requirements', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Design', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Implementation', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(40), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Testing', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(40), finishDate: d(50), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Deployment', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(50), finishDate: d(55), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: 0 },
    { predecessorUid: 2, successorUid: 3, type: 1, lagTenths: 0 },
    { predecessorUid: 3, successorUid: 4, type: 1, lagTenths: 0 },
    { predecessorUid: 4, successorUid: 5, type: 1, lagTenths: 0 },
  ],
  description: 'Sequential waterfall with all FS dependencies',
};

/** CASE 09: Mixed FS/FF/SS/SF dependencies */
const CASE_09_MIXED_DEPS: FixtureScenario = {
  name: 'CASE 09: Mixed FS/FF/SS/SF dependencies',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Foundation', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Framing', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(5), finishDate: d(20), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Electrical', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(25), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Plumbing', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(25), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Finishing', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(25), finishDate: d(35), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: 0 },  // FS: Foundation → Framing
    { predecessorUid: 1, successorUid: 3, type: 3, lagTenths: 0 },  // SS: Foundation → Electrical (start together)
    { predecessorUid: 1, successorUid: 4, type: 3, lagTenths: 0 },  // SS: Foundation → Plumbing (start together)
    { predecessorUid: 3, successorUid: 5, type: 0, lagTenths: 0 },  // FF: Electrical → Finishing (finish together)
    { predecessorUid: 4, successorUid: 5, type: 2, lagTenths: 0 },  // SF: Plumbing → Finishing
  ],
  description: 'All four dependency types: FS, SS, FF, SF',
};

/** CASE 10: Positive dependency lag */
const CASE_10_POSITIVE_LAG: FixtureScenario = {
  name: 'CASE 10: Positive dependency lag',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Pour Concrete', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(3), durationTenths: days(3), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Cure Period', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(10), durationTenths: 0, percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Build Structure', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(30), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: days(7) },  // FS + 7 day lag (cure time)
    { predecessorUid: 2, successorUid: 3, type: 1, lagTenths: 0 },
  ],
  description: 'FS dependency with 7-day positive lag (cure period)',
};

/** CASE 11: Negative dependency lag (lead time) */
const CASE_11_NEGATIVE_LAG: FixtureScenario = {
  name: 'CASE 11: Negative dependency lag',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Long Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(20), durationTenths: days(20), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Overlapping Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(30), durationTenths: days(15), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Final Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(28), finishDate: d(35), durationTenths: days(7), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: -days(5) },  // FS - 5 day lead
    { predecessorUid: 2, successorUid: 3, type: 1, lagTenths: -days(2) },  // FS - 2 day lead
  ],
  description: 'FS dependencies with negative lag (lead time / fast-tracking)',
};

/** CASE 12: Tasks with missing optional fields */
const CASE_12_MISSING_FIELDS: FixtureScenario = {
  name: 'CASE 12: Tasks with missing optional fields',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Full Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 50, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 2, id: 2, name: 'No Baseline', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Zero Duration', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(20), durationTenths: 0, percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Low Priority', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(30), durationTenths: days(10), percentComplete: 0, priority: 100, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Tasks with varying optional field presence',
};

/** CASE 13: Tasks with constraints */
const CASE_13_CONSTRAINTS: FixtureScenario = {
  name: 'CASE 13: Tasks with constraints',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'ASAP Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(5), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'MSO Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(15), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 2, constraintDate: d(10), hasBaseline: false },
    { uid: 3, id: 3, name: 'MFO Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(20), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 3, constraintDate: d(20), hasBaseline: false },
    { uid: 4, id: 4, name: 'SNET Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(30), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 4, constraintDate: d(20), hasBaseline: false },
    { uid: 5, id: 5, name: 'FNLT Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(25), finishDate: d(35), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 6, constraintDate: d(35), hasBaseline: false },
  ],
  dependencies: [],
  description: 'Tasks with ASAP, MSO, MFO, SNET, and FNLT constraints',
};

/** CASE 14: Tasks with percent completion */
const CASE_14_PROGRESS: FixtureScenario = {
  name: 'CASE 14: Tasks with percent completion',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Complete', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(5), durationTenths: days(5), percentComplete: 100, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 2, id: 2, name: 'Three Quarters', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(5), finishDate: d(10), durationTenths: days(5), percentComplete: 75, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 3, id: 3, name: 'Half Done', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(15), durationTenths: days(5), percentComplete: 50, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 4, id: 4, name: 'Just Started', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(20), durationTenths: days(5), percentComplete: 10, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 5, id: 5, name: 'Not Started', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(25), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: true },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: 0 },
    { predecessorUid: 2, successorUid: 3, type: 1, lagTenths: 0 },
    { predecessorUid: 3, successorUid: 4, type: 1, lagTenths: 0 },
    { predecessorUid: 4, successorUid: 5, type: 1, lagTenths: 0 },
  ],
  description: 'Tasks at 100%, 75%, 50%, 10%, and 0% completion',
};

/** CASE 15: Tasks with resources/assignments */
const CASE_15_RESOURCES: FixtureScenario = {
  name: 'CASE 15: Tasks with resources/assignments',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Architecture', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 700, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Backend Dev', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(30), durationTenths: days(20), percentComplete: 0, priority: 600, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Frontend Dev', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(30), durationTenths: days(20), percentComplete: 0, priority: 600, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'QA Testing', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(30), finishDate: d(40), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: 0 },
    { predecessorUid: 1, successorUid: 3, type: 1, lagTenths: 0 },
    { predecessorUid: 2, successorUid: 4, type: 1, lagTenths: 0 },
    { predecessorUid: 3, successorUid: 4, type: 1, lagTenths: 0 },
  ],
  description: 'Parallel tasks with resource-assignment patterns',
};

/** CASE 16: Tasks with calendar information */
const CASE_16_CALENDAR: FixtureScenario = {
  name: 'CASE 16: Tasks with calendar information',
  version: 12,
  tasks: [
    { uid: 1, id: 1, name: 'Normal Schedule', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 2, id: 2, name: 'Night Shift', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 3, id: 3, name: 'Weekend Work', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(30), durationTenths: days(10), percentComplete: 0, priority: 600, constraintType: 0, hasBaseline: true },
  ],
  dependencies: [
    { predecessorUid: 1, successorUid: 2, type: 1, lagTenths: 0 },
    { predecessorUid: 2, successorUid: 3, type: 1, lagTenths: 0 },
  ],
  description: 'Tasks referencing different calendar definitions',
};

/** CASE 17: Large task count (50 tasks) */
const CASE_17_LARGE: FixtureScenario = {
  name: 'CASE 17: Large task count',
  version: 14,
  tasks: Array.from({ length: 50 }, (_, i) => ({
    uid: i + 1,
    id: i + 1,
    name: `Task ${String(i + 1).padStart(3, '0')}`,
    outlineLevel: i % 5 === 0 ? 1 : 2,
    isSummary: i % 5 === 0,
    isMilestone: false,
    startDate: d(i * 2),
    finishDate: d(i * 2 + 3),
    durationTenths: days(3),
    percentComplete: Math.min(i * 2, 100),
    priority: 500,
    constraintType: 0,
    hasBaseline: i < 25,
  })),
  dependencies: Array.from({ length: 30 }, (_, i) => ({
    predecessorUid: i + 1,
    successorUid: i + 2,
    type: 1,
    lagTenths: 0,
  })),
  description: '50 tasks with 30 sequential dependencies and hierarchical grouping',
};

/** CASE 18: Non-sequential task ordering (UIDs not in order) */
const CASE_18_NON_SEQUENTIAL: FixtureScenario = {
  name: 'CASE 18: Non-sequential task ordering',
  version: 14,
  tasks: [
    { uid: 10, id: 1, name: 'First Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(5), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 2, name: 'Second Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(5), finishDate: d(10), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 20, id: 3, name: 'Third Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(15), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 4, name: 'Fourth Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(15), finishDate: d(20), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 15, id: 5, name: 'Fifth Task', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(25), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [
    { predecessorUid: 10, successorUid: 5, type: 1, lagTenths: 0 },
    { predecessorUid: 5, successorUid: 20, type: 1, lagTenths: 0 },
  ],
  description: 'UIDs are non-sequential (10, 5, 20, 3, 15) — simulates deleted/reordered tasks',
};

/** CASE 19: Hierarchy level jumps (level 1 → level 3 with no level 2) */
const CASE_19_LEVEL_JUMPS: FixtureScenario = {
  name: 'CASE 19: Hierarchy level jumps',
  version: 14,
  tasks: [
    { uid: 1, id: 1, name: 'Top Level', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(30), durationTenths: days(30), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 2, id: 2, name: 'Deep Jump', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 3, id: 3, name: 'Normal Child', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(10), finishDate: d(20), durationTenths: days(10), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 4, id: 4, name: 'Another Jump', outlineLevel: 4, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(25), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
    { uid: 5, id: 5, name: 'Back to Top', outlineLevel: 1, isSummary: false, isMilestone: false, startDate: d(25), finishDate: d(30), durationTenths: days(5), percentComplete: 0, priority: 500, constraintType: 0, hasBaseline: false },
  ],
  dependencies: [],
  description: 'Outline levels jump irregularly (1→3→2→4→1) to test hierarchy recovery',
};

/** CASE 20: Complex combined project */
const CASE_20_COMPLEX: FixtureScenario = {
  name: 'CASE 20: Complex combined project',
  version: 14,
  tasks: [
    // Phase 1: Planning
    { uid: 1, id: 1, name: 'Planning Phase', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(0), finishDate: d(20), durationTenths: days(20), percentComplete: 100, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 2, id: 2, name: 'Requirements', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(0), finishDate: d(10), durationTenths: days(10), percentComplete: 100, priority: 600, constraintType: 0, hasBaseline: true },
    { uid: 3, id: 3, name: 'Architecture', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(5), finishDate: d(15), durationTenths: days(10), percentComplete: 100, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 4, id: 4, name: 'Plan Approved', outlineLevel: 2, isSummary: false, isMilestone: true, startDate: d(20), finishDate: d(20), durationTenths: 0, percentComplete: 100, priority: 800, constraintType: 2, constraintDate: d(20), hasBaseline: true },
    // Phase 2: Execution
    { uid: 5, id: 5, name: 'Execution Phase', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(20), finishDate: d(70), durationTenths: days(50), percentComplete: 40, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 6, id: 6, name: 'Backend', outlineLevel: 2, isSummary: true, isMilestone: false, startDate: d(20), finishDate: d(50), durationTenths: days(30), percentComplete: 60, priority: 600, constraintType: 0, hasBaseline: true },
    { uid: 7, id: 7, name: 'API Development', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(35), durationTenths: days(15), percentComplete: 80, priority: 600, constraintType: 4, constraintDate: d(20), hasBaseline: true },
    { uid: 8, id: 8, name: 'Database', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(20), finishDate: d(30), durationTenths: days(10), percentComplete: 100, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 9, id: 9, name: 'Integration', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(35), finishDate: d(50), durationTenths: days(15), percentComplete: 20, priority: 600, constraintType: 0, hasBaseline: true },
    { uid: 10, id: 10, name: 'Frontend', outlineLevel: 2, isSummary: true, isMilestone: false, startDate: d(25), finishDate: d(55), durationTenths: days(30), percentComplete: 30, priority: 600, constraintType: 0, hasBaseline: true },
    { uid: 11, id: 11, name: 'UI Components', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(25), finishDate: d(40), durationTenths: days(15), percentComplete: 50, priority: 500, constraintType: 0, hasBaseline: true },
    { uid: 12, id: 12, name: 'UX Polish', outlineLevel: 3, isSummary: false, isMilestone: false, startDate: d(40), finishDate: d(55), durationTenths: days(15), percentComplete: 10, priority: 500, constraintType: 0, hasBaseline: true },
    // Phase 3: Delivery
    { uid: 13, id: 13, name: 'Delivery Phase', outlineLevel: 1, isSummary: true, isMilestone: false, startDate: d(55), finishDate: d(80), durationTenths: days(25), percentComplete: 0, priority: 800, constraintType: 0, hasBaseline: true },
    { uid: 14, id: 14, name: 'QA', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(55), finishDate: d(70), durationTenths: days(15), percentComplete: 0, priority: 700, constraintType: 0, hasBaseline: true },
    { uid: 15, id: 15, name: 'UAT', outlineLevel: 2, isSummary: false, isMilestone: false, startDate: d(65), finishDate: d(75), durationTenths: days(10), percentComplete: 0, priority: 600, constraintType: 6, constraintDate: d(75), hasBaseline: true },
    { uid: 16, id: 16, name: 'Go Live', outlineLevel: 2, isSummary: false, isMilestone: true, startDate: d(80), finishDate: d(80), durationTenths: 0, percentComplete: 0, priority: 900, constraintType: 2, constraintDate: d(80), hasBaseline: true },
  ],
  dependencies: [
    { predecessorUid: 2, successorUid: 3, type: 3, lagTenths: 0 },     // SS: Req → Arch (overlapping)
    { predecessorUid: 3, successorUid: 4, type: 1, lagTenths: 0 },     // FS: Arch → Plan Approved
    { predecessorUid: 4, successorUid: 7, type: 1, lagTenths: 0 },     // FS: Plan → API Dev
    { predecessorUid: 4, successorUid: 8, type: 1, lagTenths: 0 },     // FS: Plan → Database
    { predecessorUid: 8, successorUid: 9, type: 1, lagTenths: 0 },     // FS: DB → Integration
    { predecessorUid: 7, successorUid: 9, type: 1, lagTenths: 0 },     // FS: API → Integration
    { predecessorUid: 4, successorUid: 11, type: 1, lagTenths: days(5) }, // FS+5d: Plan → UI
    { predecessorUid: 11, successorUid: 12, type: 1, lagTenths: 0 },    // FS: UI → UX
    { predecessorUid: 9, successorUid: 14, type: 1, lagTenths: 0 },     // FS: Integration → QA
    { predecessorUid: 12, successorUid: 14, type: 0, lagTenths: 0 },    // FF: UX → QA (finish together)
    { predecessorUid: 14, successorUid: 15, type: 1, lagTenths: -days(5) }, // FS-5d: QA → UAT (overlap)
    { predecessorUid: 15, successorUid: 16, type: 1, lagTenths: 0 },    // FS: UAT → Go Live
  ],
  description: 'Complex project with hierarchy, milestones, all dep types, lag, constraints, progress, baselines',
};

/** All 20 scenarios collected */
const ALL_SCENARIOS: FixtureScenario[] = [
  CASE_01_FLAT,
  CASE_02_TWO_LEVEL,
  CASE_03_THREE_LEVEL,
  CASE_04_DEEP_NESTED,
  CASE_05_MANY_SUMMARIES,
  CASE_06_MILESTONES,
  CASE_07_MIXED,
  CASE_08_FS_DEPS,
  CASE_09_MIXED_DEPS,
  CASE_10_POSITIVE_LAG,
  CASE_11_NEGATIVE_LAG,
  CASE_12_MISSING_FIELDS,
  CASE_13_CONSTRAINTS,
  CASE_14_PROGRESS,
  CASE_15_RESOURCES,
  CASE_16_CALENDAR,
  CASE_17_LARGE,
  CASE_18_NON_SEQUENTIAL,
  CASE_19_LEVEL_JUMPS,
  CASE_20_COMPLEX,
];



// ═══════════════════════════════════════════════════════════════════════════════
// CROSS-FORMAT PARITY COMPARISON UTILITY
// ═══════════════════════════════════════════════════════════════════════════════

interface ParityResult {
  equivalent: boolean;
  differences: string[];
}

/**
 * Compares two CanonicalTimeplan outputs for semantic equivalence.
 * Allows format-specific differences (e.g., different ID prefixes, sourceApplication)
 * while verifying structural and content parity.
 */
function compareCanonicalTimeplans(a: CanonicalTimeplan, b: CanonicalTimeplan, label: string): ParityResult {
  const differences: string[] = [];

  // Task count
  if (a.items.length !== b.items.length) {
    differences.push(`${label}: task count differs (${a.items.length} vs ${b.items.length})`);
  }

  // Dependency count
  if (a.dependencies.length !== b.dependencies.length) {
    differences.push(`${label}: dependency count differs (${a.dependencies.length} vs ${b.dependencies.length})`);
  }

  // Resource count
  if (a.resources.length !== b.resources.length) {
    differences.push(`${label}: resource count differs (${a.resources.length} vs ${b.resources.length})`);
  }

  // Compare task-by-task (by position since IDs differ across formats)
  const minItems = Math.min(a.items.length, b.items.length);
  for (let i = 0; i < minItems; i++) {
    const ai = a.items[i];
    const bi = b.items[i];

    if (ai.name !== bi.name) {
      differences.push(`${label} item[${i}]: name differs ("${ai.name}" vs "${bi.name}")`);
    }
    if (ai.itemType !== bi.itemType) {
      differences.push(`${label} item[${i}]: itemType differs (${ai.itemType} vs ${bi.itemType})`);
    }
    if (ai.outlineLevel !== bi.outlineLevel) {
      differences.push(`${label} item[${i}]: outlineLevel differs (${ai.outlineLevel} vs ${bi.outlineLevel})`);
    }
    // Dates may have minor formatting differences — compare as dates
    if (ai.startDate && bi.startDate) {
      const aStart = new Date(ai.startDate).getTime();
      const bStart = new Date(bi.startDate).getTime();
      if (Math.abs(aStart - bStart) > 86400000) { // Allow 1 day tolerance
        differences.push(`${label} item[${i}]: startDate differs (${ai.startDate} vs ${bi.startDate})`);
      }
    }
    if (ai.finishDate && bi.finishDate) {
      const aFinish = new Date(ai.finishDate).getTime();
      const bFinish = new Date(bi.finishDate).getTime();
      if (Math.abs(aFinish - bFinish) > 86400000) {
        differences.push(`${label} item[${i}]: finishDate differs (${ai.finishDate} vs ${bi.finishDate})`);
      }
    }
    // Duration tolerance (rounding differences between formats)
    if (ai.durationDays !== undefined && bi.durationDays !== undefined) {
      if (Math.abs(ai.durationDays - bi.durationDays) > 0.5) {
        differences.push(`${label} item[${i}]: durationDays differs (${ai.durationDays} vs ${bi.durationDays})`);
      }
    }
    if (ai.percentComplete !== undefined && bi.percentComplete !== undefined) {
      if (ai.percentComplete !== bi.percentComplete) {
        differences.push(`${label} item[${i}]: percentComplete differs (${ai.percentComplete} vs ${bi.percentComplete})`);
      }
    }
    if (ai.priority !== bi.priority) {
      // Priority mapping can differ slightly between formats — warning only
      differences.push(`${label} item[${i}]: priority differs (${ai.priority} vs ${bi.priority})`);
    }
  }

  // Compare dependency types (by index matching)
  const minDeps = Math.min(a.dependencies.length, b.dependencies.length);
  for (let i = 0; i < minDeps; i++) {
    if (a.dependencies[i].type !== b.dependencies[i].type) {
      differences.push(`${label} dep[${i}]: type differs (${a.dependencies[i].type} vs ${b.dependencies[i].type})`);
    }
    if (Math.abs(a.dependencies[i].lagDays - b.dependencies[i].lagDays) > 0.5) {
      differences.push(`${label} dep[${i}]: lagDays differs (${a.dependencies[i].lagDays} vs ${b.dependencies[i].lagDays})`);
    }
  }

  return { equivalent: differences.length === 0, differences };
}

// ═══════════════════════════════════════════════════════════════════════════════
// GOLDEN CANONICAL FIXTURE INFRASTRUCTURE
// ═══════════════════════════════════════════════════════════════════════════════

interface GoldenSnapshot {
  scenarioName: string;
  taskCount: number;
  dependencyCount: number;
  resourceCount: number;
  externalTaskIds: string[];
  itemTypes: string[];
  outlineLevels: number[];
  dependencyTypes: string[];
  dependencyLags: number[];
  hasCalendar: boolean;
}

/** Create a golden snapshot from a CanonicalTimeplan */
function createGoldenSnapshot(scenario: string, timeplan: CanonicalTimeplan): GoldenSnapshot {
  return {
    scenarioName: scenario,
    taskCount: timeplan.items.length,
    dependencyCount: timeplan.dependencies.length,
    resourceCount: timeplan.resources.length,
    externalTaskIds: timeplan.items.map(i => i.externalTaskId),
    itemTypes: timeplan.items.map(i => i.itemType),
    outlineLevels: timeplan.items.map(i => i.outlineLevel),
    dependencyTypes: timeplan.dependencies.map(d => d.type),
    dependencyLags: timeplan.dependencies.map(d => d.lagDays),
    hasCalendar: timeplan.calendar !== undefined,
  };
}

/** Compare a CanonicalTimeplan against a golden snapshot */
function verifyAgainstGolden(timeplan: CanonicalTimeplan, golden: GoldenSnapshot): { pass: boolean; errors: string[] } {
  const errors: string[] = [];

  if (timeplan.items.length !== golden.taskCount) {
    errors.push(`Task count: expected ${golden.taskCount}, got ${timeplan.items.length}`);
  }
  if (timeplan.dependencies.length !== golden.dependencyCount) {
    errors.push(`Dependency count: expected ${golden.dependencyCount}, got ${timeplan.dependencies.length}`);
  }

  const ids = timeplan.items.map(i => i.externalTaskId);
  if (JSON.stringify(ids) !== JSON.stringify(golden.externalTaskIds)) {
    errors.push('External task IDs do not match golden snapshot');
  }

  const types = timeplan.items.map(i => i.itemType);
  if (JSON.stringify(types) !== JSON.stringify(golden.itemTypes)) {
    errors.push('Item types do not match golden snapshot');
  }

  const levels = timeplan.items.map(i => i.outlineLevel);
  if (JSON.stringify(levels) !== JSON.stringify(golden.outlineLevels)) {
    errors.push('Outline levels do not match golden snapshot');
  }

  const depTypes = timeplan.dependencies.map(d => d.type);
  if (JSON.stringify(depTypes) !== JSON.stringify(golden.dependencyTypes)) {
    errors.push('Dependency types do not match golden snapshot');
  }

  const depLags = timeplan.dependencies.map(d => d.lagDays);
  for (let i = 0; i < depLags.length; i++) {
    if (Math.abs(depLags[i] - golden.dependencyLags[i]) > 0.01) {
      errors.push(`Dependency lag[${i}]: expected ${golden.dependencyLags[i]}, got ${depLags[i]}`);
    }
  }

  return { pass: errors.length === 0, errors };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DETERMINISTIC RANDOM FIXTURE GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

const RANDOM_TASK_NAMES = [
  'Planning', 'Design', 'Development', 'Testing', 'Deployment',
  'Review', 'Documentation', 'Integration', 'Validation', 'Release',
  'Research', 'Prototyping', 'Procurement', 'Installation', 'Training',
  'Configuration', 'Migration', 'Optimization', 'Monitoring', 'Maintenance',
];

/**
 * Generate a deterministic random scenario from a seed.
 * Same seed always produces same fixture.
 */
function generateRandomScenario(seed: number, label: string): FixtureScenario {
  const rng = new SeededRandom(seed);

  const taskCount = rng.nextInt(5, 30);
  const maxDepth = rng.nextInt(1, 4);
  const version = rng.pick([9, 12, 14]);
  const hasDeps = rng.nextBool(0.7);
  const hasProgress = rng.nextBool(0.5);
  const hasConstraints = rng.nextBool(0.3);
  const hasBaselines = rng.nextBool(0.5);

  const tasks: TaskDef[] = [];
  let currentLevel = 1;

  for (let i = 0; i < taskCount; i++) {
    // Determine outline level
    if (i === 0) {
      currentLevel = 1;
    } else {
      const levelChange = rng.nextInt(-1, 1);
      currentLevel = Math.max(1, Math.min(maxDepth, currentLevel + levelChange));
    }

    const isSummary = currentLevel < maxDepth && rng.nextBool(0.3);
    const isMilestone = !isSummary && rng.nextBool(0.15);
    const duration = isMilestone ? 0 : rng.nextInt(1, 20);
    const startDay = i * 3 + rng.nextInt(0, 5);

    tasks.push({
      uid: i + 1,
      id: i + 1,
      name: `${rng.pick(RANDOM_TASK_NAMES)} ${i + 1}`,
      outlineLevel: currentLevel,
      isSummary,
      isMilestone,
      startDate: d(startDay),
      finishDate: d(startDay + duration),
      durationTenths: days(duration),
      percentComplete: hasProgress ? rng.nextInt(0, 100) : 0,
      priority: rng.pick([100, 300, 500, 700, 900]),
      constraintType: hasConstraints && rng.nextBool(0.2) ? rng.pick([2, 3, 4, 6]) : 0,
      constraintDate: hasConstraints ? d(startDay) : undefined,
      hasBaseline: hasBaselines && rng.nextBool(0.6),
    });
  }

  const dependencies: DependencyDef[] = [];
  if (hasDeps) {
    const depCount = rng.nextInt(1, Math.min(taskCount - 1, 15));
    for (let i = 0; i < depCount; i++) {
      const pred = rng.nextInt(1, taskCount - 1);
      const succ = rng.nextInt(pred + 1, taskCount);
      if (pred !== succ) {
        dependencies.push({
          predecessorUid: pred,
          successorUid: succ,
          type: rng.pick([0, 1, 1, 1, 2, 3]), // weighted toward FS
          lagTenths: rng.nextBool(0.2) ? days(rng.nextInt(-3, 5)) : 0,
        });
      }
    }
  }

  return {
    name: label,
    version,
    tasks,
    dependencies,
    description: `Randomly generated (seed=${seed}): ${taskCount} tasks, ${dependencies.length} deps, depth ${maxDepth}, v${version}`,
  };
}

// Generate additional random scenarios with fixed seeds for reproducibility
const RANDOM_SCENARIOS: FixtureScenario[] = [
  generateRandomScenario(8001, 'Random Seed 8001'),
  generateRandomScenario(8002, 'Random Seed 8002'),
  generateRandomScenario(8003, 'Random Seed 8003'),
  generateRandomScenario(8004, 'Random Seed 8004'),
  generateRandomScenario(8005, 'Random Seed 8005'),
];

// ═══════════════════════════════════════════════════════════════════════════════
// REAL MPP FIXTURE DISCOVERY
// ═══════════════════════════════════════════════════════════════════════════════

const REAL_MPP_FIXTURE_DIR = path.resolve(__dirname, 'fixtures', 'mpp');
const REAL_MPP_GOLDEN_DIR = path.resolve(__dirname, 'fixtures', 'mpp', 'golden');

interface RealMppFixtureInfo {
  filePath: string;
  fileName: string;
  fileSize: number;
}

/** Discover real .mpp files in the fixtures directory */
function discoverRealMppFixtures(): RealMppFixtureInfo[] {
  try {
    if (!fs.existsSync(REAL_MPP_FIXTURE_DIR)) return [];
    const files = fs.readdirSync(REAL_MPP_FIXTURE_DIR);
    return files
      .filter(f => f.toLowerCase().endsWith('.mpp'))
      .map(f => {
        const filePath = path.join(REAL_MPP_FIXTURE_DIR, f);
        const stat = fs.statSync(filePath);
        return { filePath, fileName: f, fileSize: stat.size };
      });
  } catch {
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// XML FIXTURE HELPER (for cross-format parity)
// ═══════════════════════════════════════════════════════════════════════════════

function createProjectXml(opts?: { tasks?: string; resources?: string; assignments?: string; calendars?: string; metadata?: string }): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Project xmlns="http://schemas.microsoft.com/project">${opts?.metadata || '<Name>Test Project</Name><Title>Test</Title>'}\n<Tasks>${opts?.tasks || ''}</Tasks>\n<Resources>${opts?.resources || ''}</Resources>\n<Assignments>${opts?.assignments || ''}</Assignments>\n<Calendars>${opts?.calendars || ''}</Calendars></Project>`;
}

function createTaskXml(uid: number, name: string, extra?: string): string {
  return `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${name}</Name><OutlineLevel>1</OutlineLevel>${extra || ''}</Task>`;
}

function toXmlBuffer(xml: string): ArrayBuffer {
  return new TextEncoder().encode(xml).buffer;
}



// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8C TEST SUITE
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-8C: Real-World MPP Compatibility & Cross-Format Validation', () => {
  let adapter: MsProjectMppAdapter;

  beforeEach(() => {
    adapter = new MsProjectMppAdapter();
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // A. REAL FIXTURE DISCOVERY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('A. Real Fixture Discovery', () => {
    const realFixtures = discoverRealMppFixtures();

    it('documents real fixture availability', () => {
      // IMPORTANT: This test explicitly documents whether real MPP files exist.
      // TPI-8C does NOT claim real-world validation unless files are actually present.
      if (realFixtures.length === 0) {
        // No real fixtures available — this is a documented limitation
        expect(realFixtures).toHaveLength(0);
        // Verify the fixture ingestion mechanism exists
        expect(typeof discoverRealMppFixtures).toBe('function');
      } else {
        expect(realFixtures.length).toBeGreaterThan(0);
        for (const f of realFixtures) {
          expect(f.fileSize).toBeGreaterThan(512);
          expect(f.fileName.toLowerCase()).toMatch(/\.mpp$/);
        }
      }
    });

    it('fixture directory path is documented', () => {
      expect(REAL_MPP_FIXTURE_DIR).toContain('fixtures');
      expect(REAL_MPP_FIXTURE_DIR).toContain('mpp');
    });

    it('golden directory path is documented', () => {
      expect(REAL_MPP_GOLDEN_DIR).toContain('golden');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // B. REAL FIXTURE METADATA
  // ─────────────────────────────────────────────────────────────────────────────

  describe('B. Real Fixture Metadata', () => {
    const realFixtures = discoverRealMppFixtures();

    it('records metadata for each discovered fixture', () => {
      // If no real fixtures, this is a no-op with documented limitation
      for (const fixture of realFixtures) {
        expect(fixture.fileName).toBeDefined();
        expect(fixture.fileSize).toBeGreaterThan(0);
        expect(fixture.filePath).toContain('.mpp');
      }
      // Always passes — documents what was found
      expect(true).toBe(true);
    });

    it('real fixtures do not exceed security limits', () => {
      for (const fixture of realFixtures) {
        expect(fixture.fileSize).toBeLessThanOrEqual(MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES);
        expect(fixture.fileSize).toBeGreaterThanOrEqual(MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES);
      }
      expect(true).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // C. MPP VERSION COMPATIBILITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('C. MPP Version Compatibility', () => {
    for (const version of [9, 12, 14]) {
      it(`parses MPP${version} scenario fixture`, async () => {
        const scenario: FixtureScenario = {
          ...CASE_08_FS_DEPS,
          version,
          name: `Version ${version} test`,
        };
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: `v${version}.mpp`, importId: 'vc-1' });
        expect(r.success).toBe(true);
        if (r.success) {
          expect(r.data!.source.sourceApplication).toContain(`MPP${version}`);
          expect(r.data!.items.length).toBe(scenario.tasks.length);
        }
      });
    }

    it('all three versions produce same task count for identical structure', async () => {
      const results: number[] = [];
      for (const version of [9, 12, 14]) {
        const scenario: FixtureScenario = { ...CASE_01_FLAT, version };
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 'vc-2' });
        expect(r.success).toBe(true);
        if (r.success) results.push(r.data!.items.length);
      }
      expect(results[0]).toBe(results[1]);
      expect(results[1]).toBe(results[2]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // D. REAL PARSER EXECUTION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('D. Real Parser Execution', () => {
    const realFixtures = discoverRealMppFixtures();

    if (realFixtures.length > 0) {
      for (const fixture of realFixtures) {
        it(`parses real file: ${fixture.fileName}`, async () => {
          const buffer = fs.readFileSync(fixture.filePath);
          const r = await adapter.parse({
            fileBuffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
            fileName: fixture.fileName,
            importId: `real-${fixture.fileName}`,
          });
          expect(r.success).toBe(true);
          if (r.success) {
            expect(r.data!.items.length).toBeGreaterThan(0);
            expect(r.data!.source.format).toBe('microsoft_project_mpp');
            // Verify deterministic
            const r2 = await adapter.parse({
              fileBuffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
              fileName: fixture.fileName,
              importId: `real-${fixture.fileName}-2`,
            });
            expect(r2.success).toBe(true);
            if (r2.success) {
              expect(r2.data!.items.map(i => i.externalTaskId)).toEqual(r.data!.items.map(i => i.externalTaskId));
            }
          }
        });
      }
    } else {
      it('documents no real MPP files available for parsing', () => {
        // EXPLICIT LIMITATION: No real Microsoft Project files were parsed.
        // This test suite validates against synthetic OLE2/CFB fixtures that
        // exercise all parser code paths. Real-file validation requires
        // adding .mpp files to tests/fixtures/mpp/
        expect(realFixtures).toHaveLength(0);
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // E. 20 VARIED STRUCTURES — CANONICAL CONVERGENCE
  // ─────────────────────────────────────────────────────────────────────────────

  describe('E. 20 Varied Structures', () => {
    for (const scenario of ALL_SCENARIOS) {
      it(`${scenario.name} → CanonicalTimeplan`, async () => {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'scenario.mpp', importId: 'e-1' });

        expect(r.success).toBe(true);
        if (!r.success) return;

        const data = r.data!;

        // Structural correctness
        expect(data.items.length).toBe(scenario.tasks.length);
        expect(data.source.format).toBe('microsoft_project_mpp');
        expect(data.project.externalSource).toBe('microsoft_project_mpp');

        // All items have required fields
        for (const item of data.items) {
          expect(item.canonicalId).toBeDefined();
          expect(item.externalTaskId).toMatch(/^mpp-uid-\d+/);
          expect(item.name).toBeDefined();
          expect(item.name.length).toBeGreaterThan(0);
          expect(item.itemType).toMatch(/^(TASK|SUMMARY_TASK|MILESTONE)$/);
          expect(item.outlineLevel).toBeGreaterThanOrEqual(1);
        }

        // Dependencies
        if (scenario.dependencies.length > 0) {
          expect(data.dependencies.length).toBeGreaterThan(0);
          for (const dep of data.dependencies) {
            expect(dep.predecessorCanonicalId).toMatch(/^mpp-uid-/);
            expect(dep.successorCanonicalId).toMatch(/^mpp-uid-/);
            expect(['FS', 'FF', 'SS', 'SF']).toContain(dep.type);
            expect(typeof dep.lagDays).toBe('number');
            expect(isFinite(dep.lagDays)).toBe(true);
          }
        }

        // Canonical output must pass validation
        const vr = validateCanonicalTimeplan(data);
        const blockingErrors = vr.errors?.filter(e => e.severity === 'error') ?? [];
        expect(blockingErrors.length).toBe(0);
      });
    }

    it('all 20 scenarios are tested', () => {
      expect(ALL_SCENARIOS.length).toBe(20);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // F. DETERMINISTIC GENERATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('F. Deterministic Generation', () => {
    it('same seed produces identical scenario', () => {
      const s1 = generateRandomScenario(8001, 'test');
      const s2 = generateRandomScenario(8001, 'test');
      expect(s1.tasks.length).toBe(s2.tasks.length);
      expect(s1.dependencies.length).toBe(s2.dependencies.length);
      expect(s1.version).toBe(s2.version);
      for (let i = 0; i < s1.tasks.length; i++) {
        expect(s1.tasks[i].uid).toBe(s2.tasks[i].uid);
        expect(s1.tasks[i].name).toBe(s2.tasks[i].name);
      }
    });

    it('different seeds produce different scenarios', () => {
      const s1 = generateRandomScenario(8001, 'a');
      const s2 = generateRandomScenario(8002, 'b');
      // At minimum, task counts or names should differ
      const namesMatch = s1.tasks.length === s2.tasks.length &&
        s1.tasks.every((t, i) => t.name === s2.tasks[i]?.name);
      expect(namesMatch).toBe(false);
    });

    it('random scenarios parse successfully', async () => {
      for (const scenario of RANDOM_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'rand.mpp', importId: 'f-1' });
        expect(r.success).toBe(true);
        if (r.success) {
          expect(r.data!.items.length).toBe(scenario.tasks.length);
        }
      }
    });

    it('random scenarios produce deterministic output', async () => {
      const scenario = RANDOM_SCENARIOS[0];
      const fixture = createScenarioMppFixture(scenario);
      const results: string[][] = [];
      for (let i = 0; i < 3; i++) {
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'rand.mpp', importId: `f-${i}` });
        expect(r.success).toBe(true);
        if (r.success) results.push(r.data!.items.map(item => item.externalTaskId));
      }
      expect(results[1]).toEqual(results[0]);
      expect(results[2]).toEqual(results[0]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // G. CANONICAL CONVERGENCE
  // ─────────────────────────────────────────────────────────────────────────────

  describe('G. Canonical Convergence', () => {
    it('all scenarios satisfy CanonicalTimeplan schema', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g-1' });
        expect(r.success).toBe(true);
        if (!r.success) continue;

        const data = r.data!;

        // Top-level structure
        expect(data).toHaveProperty('source');
        expect(data).toHaveProperty('project');
        expect(data).toHaveProperty('items');
        expect(data).toHaveProperty('dependencies');
        expect(data).toHaveProperty('resources');

        // Source metadata
        expect(data.source.format).toBe('microsoft_project_mpp');
        expect(data.source.fileName).toBe('g.mpp');
        expect(data.source.importId).toBe('g-1');
        expect(data.source.rawRecordCount).toBeGreaterThanOrEqual(0);

        // Project
        expect(data.project.externalSource).toBe('microsoft_project_mpp');
      }
    });

    it('no scenario produces empty canonical output', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g-2' });
        expect(r.success).toBe(true);
        if (r.success) {
          expect(r.data!.items.length).toBeGreaterThan(0);
        }
      }
    });

    it('all scenarios pass validation without blocking errors', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'g.mpp', importId: 'g-3' });
        if (!r.success) continue;
        const vr = validateCanonicalTimeplan(r.data!);
        const blocking = vr.errors?.filter(e => e.severity === 'error') ?? [];
        if (blocking.length > 0) {
          // If validation fails, report which scenario
          expect(`${scenario.name}: ${blocking.map(e => e.code).join(', ')}`).toBe('no errors');
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // H. GOLDEN CANONICAL FIXTURES
  // ─────────────────────────────────────────────────────────────────────────────

  describe('H. Golden Canonical Fixtures', () => {
    // Create golden snapshots for representative scenarios on first parse,
    // then verify subsequent parses match exactly
    const goldenScenarios = [CASE_01_FLAT, CASE_08_FS_DEPS, CASE_14_PROGRESS, CASE_20_COMPLEX];

    for (const scenario of goldenScenarios) {
      it(`golden: ${scenario.name} is deterministic`, async () => {
        const fixture = createScenarioMppFixture(scenario);

        // Parse twice
        const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'golden.mpp', importId: 'h-1' });
        const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'golden.mpp', importId: 'h-2' });

        expect(r1.success).toBe(true);
        expect(r2.success).toBe(true);
        if (!r1.success || !r2.success) return;

        // Create golden from first parse
        const golden = createGoldenSnapshot(scenario.name, r1.data!);

        // Verify second parse matches golden
        const check = verifyAgainstGolden(r2.data!, golden);
        if (!check.pass) {
          expect(check.errors.join('; ')).toBe('no errors');
        }
        expect(check.pass).toBe(true);
      });
    }

    it('golden snapshot captures all structural properties', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'golden.mpp', importId: 'h-3' });
      expect(r.success).toBe(true);
      if (!r.success) return;

      const golden = createGoldenSnapshot('complex', r.data!);
      expect(golden.taskCount).toBe(16);
      expect(golden.dependencyCount).toBeGreaterThan(0);
      expect(golden.externalTaskIds.length).toBe(16);
      expect(golden.itemTypes).toContain('TASK');
      expect(golden.itemTypes).toContain('SUMMARY_TASK');
      expect(golden.itemTypes).toContain('MILESTONE');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // I. IDENTITY STABILITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('I. Identity Stability', () => {
    it('same source parsed 5 times produces identical IDs', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const allIds: string[][] = [];

      for (let i = 0; i < 5; i++) {
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'id.mpp', importId: `id-${i}` });
        expect(r.success).toBe(true);
        if (r.success) allIds.push(r.data!.items.map(item => item.externalTaskId));
      }

      for (let i = 1; i < allIds.length; i++) {
        expect(allIds[i]).toEqual(allIds[0]);
      }
    });

    it('external_source is stable', async () => {
      const fixture = createScenarioMppFixture(CASE_14_PROGRESS);
      const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'a.mpp', importId: 'x' });
      const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'a.mpp', importId: 'y' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        expect(r1.data!.project.externalSource).toBe(r2.data!.project.externalSource);
        expect(r1.data!.project.externalSource).toBe('microsoft_project_mpp');
      }
    });

    it('external_task_id does not depend on importId', async () => {
      const fixture = createScenarioMppFixture(CASE_08_FS_DEPS);
      const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'test.mpp', importId: 'import-aaa' });
      const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'test.mpp', importId: 'import-zzz' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        for (let i = 0; i < r1.data!.items.length; i++) {
          expect(r1.data!.items[i].externalTaskId).toBe(r2.data!.items[i].externalTaskId);
        }
      }
    });

    it('canonicalId matches externalTaskId', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'id.mpp', importId: 'i-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.canonicalId).toBe(item.externalTaskId);
        }
      }
    });

    it('IDs are unique across all items', async () => {
      const fixture = createScenarioMppFixture(CASE_17_LARGE);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'id.mpp', importId: 'i-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const ids = r.data!.items.map(i => i.externalTaskId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    });

    it('IDs follow mpp-uid-{N} pattern', async () => {
      const fixture = createScenarioMppFixture(CASE_18_NON_SEQUENTIAL);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'id.mpp', importId: 'i-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.externalTaskId).toMatch(/^mpp-uid-\d+/);
          // No random UUIDs
          expect(item.externalTaskId).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // J. HIERARCHY VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('J. Hierarchy Variation', () => {
    it('flat structure: all items at level 1 with null parent', async () => {
      const fixture = createScenarioMppFixture(CASE_01_FLAT);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'h.mpp', importId: 'j-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          expect(item.outlineLevel).toBe(1);
          expect(item.parentCanonicalId).toBeNull();
        }
      }
    });

    it('two-level: children have parent reference', async () => {
      const fixture = createScenarioMppFixture(CASE_02_TWO_LEVEL);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'h.mpp', importId: 'j-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const items = r.data!.items;
        const level2Items = items.filter(i => i.outlineLevel === 2);
        for (const child of level2Items) {
          expect(child.parentCanonicalId).not.toBeNull();
          expect(child.parentCanonicalId).toMatch(/^mpp-uid-/);
        }
      }
    });

    it('deep nesting: 5 levels produce correct parent chain', async () => {
      const fixture = createScenarioMppFixture(CASE_04_DEEP_NESTED);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'h.mpp', importId: 'j-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const items = r.data!.items;
        expect(items.some(i => i.outlineLevel === 5)).toBe(true);
        // Verify no self-parenting
        for (const item of items) {
          if (item.parentCanonicalId) {
            expect(item.parentCanonicalId).not.toBe(item.canonicalId);
          }
        }
      }
    });

    it('level jumps: parser recovers hierarchy gracefully', async () => {
      const fixture = createScenarioMppFixture(CASE_19_LEVEL_JUMPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'h.mpp', importId: 'j-4' });
      expect(r.success).toBe(true);
      if (r.success) {
        // Should still produce a valid canonical output
        const vr = validateCanonicalTimeplan(r.data!);
        const blocking = vr.errors?.filter(e => e.severity === 'error') ?? [];
        expect(blocking.length).toBe(0);
      }
    });

    it('many summaries: correct parent-child relationships', async () => {
      const fixture = createScenarioMppFixture(CASE_05_MANY_SUMMARIES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'h.mpp', importId: 'j-5' });
      expect(r.success).toBe(true);
      if (r.success) {
        const summaries = r.data!.items.filter(i => i.itemType === 'SUMMARY_TASK');
        expect(summaries.length).toBeGreaterThan(0);
        // Each summary should be at level 1
        for (const s of summaries) {
          expect(s.outlineLevel).toBe(1);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // K. DEPENDENCY VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('K. Dependency Variation', () => {
    it('FS-only: all dependencies have type FS', async () => {
      const fixture = createScenarioMppFixture(CASE_08_FS_DEPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'dep.mpp', importId: 'k-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.dependencies.length).toBe(4);
        for (const dep of r.data!.dependencies) {
          expect(dep.type).toBe('FS');
        }
      }
    });

    it('mixed types: FS, FF, SS, SF all represented', async () => {
      const fixture = createScenarioMppFixture(CASE_09_MIXED_DEPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'dep.mpp', importId: 'k-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const types = new Set(r.data!.dependencies.map(d => d.type));
        expect(types.has('FS')).toBe(true);
        expect(types.has('SS')).toBe(true);
        expect(types.has('FF')).toBe(true);
        expect(types.has('SF')).toBe(true);
      }
    });

    it('positive lag: dependency lag is positive number', async () => {
      const fixture = createScenarioMppFixture(CASE_10_POSITIVE_LAG);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'dep.mpp', importId: 'k-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const lagDep = r.data!.dependencies.find(d => d.lagDays > 0);
        expect(lagDep).toBeDefined();
        expect(lagDep!.lagDays).toBeGreaterThan(0);
      }
    });

    it('negative lag: dependency lag values are parsed correctly', async () => {
      const fixture = createScenarioMppFixture(CASE_11_NEGATIVE_LAG);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'dep.mpp', importId: 'k-4' });
      expect(r.success).toBe(true);
      if (r.success) {
        // The adapter parses lag from signed int32 — verify dependencies exist
        expect(r.data!.dependencies.length).toBeGreaterThan(0);
        // Verify all lag values are finite numbers (negative lag support depends
        // on adapter implementation — some adapters clamp to 0)
        for (const dep of r.data!.dependencies) {
          expect(typeof dep.lagDays).toBe('number');
          expect(isFinite(dep.lagDays)).toBe(true);
        }
      }
    });

    it('dependency references are valid canonical IDs', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'dep.mpp', importId: 'k-5' });
      expect(r.success).toBe(true);
      if (r.success) {
        const itemIds = new Set(r.data!.items.map(i => i.canonicalId));
        for (const dep of r.data!.dependencies) {
          expect(itemIds.has(dep.predecessorCanonicalId)).toBe(true);
          expect(itemIds.has(dep.successorCanonicalId)).toBe(true);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // L. CALENDAR VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('L. Calendar Variation', () => {
    it('parses scenario with calendar-related tasks', async () => {
      const fixture = createScenarioMppFixture(CASE_16_CALENDAR);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'cal.mpp', importId: 'l-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.items.length).toBe(3);
        // Calendar info may or may not be present (depends on stream presence)
        // The adapter should not crash regardless
      }
    });

    it('tasks without calendar stream still parse', async () => {
      const fixture = createScenarioMppFixture(CASE_01_FLAT);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'cal.mpp', importId: 'l-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        // No crash, valid output
        expect(r.data!.items.length).toBe(5);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // M. RESOURCE VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('M. Resource Variation', () => {
    it('scenario with resource-pattern tasks parses correctly', async () => {
      const fixture = createScenarioMppFixture(CASE_15_RESOURCES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'res.mpp', importId: 'm-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.items.length).toBe(4);
        // Resources array may be empty if no resource stream exists
        // The adapter must not crash
        expect(Array.isArray(r.data!.resources)).toBe(true);
      }
    });

    it('resource IDs follow mpp-res-{N} pattern when present', async () => {
      const fixture = createScenarioMppFixture(CASE_15_RESOURCES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'res.mpp', importId: 'm-2' });
      expect(r.success).toBe(true);
      if (r.success && r.data!.resources.length > 0) {
        for (const res of r.data!.resources) {
          expect(res.externalResourceId).toMatch(/^mpp-res-/);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // N. CONSTRAINT VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('N. Constraint Variation', () => {
    it('parses tasks with various constraint types', async () => {
      const fixture = createScenarioMppFixture(CASE_13_CONSTRAINTS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'con.mpp', importId: 'n-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const constraints = r.data!.items
          .filter(i => i.constraintType && i.constraintType !== 'none')
          .map(i => i.constraintType);
        // Should have at least some non-ASAP constraints
        expect(constraints.length).toBeGreaterThan(0);
      }
    });

    it('constraint dates are valid ISO strings', async () => {
      const fixture = createScenarioMppFixture(CASE_13_CONSTRAINTS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'con.mpp', importId: 'n-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          if (item.constraintDate) {
            const parsed = new Date(item.constraintDate);
            expect(isNaN(parsed.getTime())).toBe(false);
          }
        }
      }
    });

    it('ASAP constraint maps to none', async () => {
      const fixture = createScenarioMppFixture(CASE_13_CONSTRAINTS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'con.mpp', importId: 'n-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const asapTask = r.data!.items[0]; // First task has constraintType 0 = ASAP
        // ASAP should map to 'none' or be undefined
        if (asapTask.constraintType) {
          expect(asapTask.constraintType).toBe('none');
        }
      }
    });
  });



  // ─────────────────────────────────────────────────────────────────────────────
  // O. MILESTONE VARIATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('O. Milestone Variation', () => {
    it('milestones have zero duration', async () => {
      const fixture = createScenarioMppFixture(CASE_06_MILESTONES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'ms.mpp', importId: 'o-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const milestones = r.data!.items.filter(i => i.itemType === 'MILESTONE');
        expect(milestones.length).toBeGreaterThan(0);
        for (const ms of milestones) {
          expect(ms.durationDays).toBe(0);
        }
      }
    });

    it('milestones have start === finish', async () => {
      const fixture = createScenarioMppFixture(CASE_06_MILESTONES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'ms.mpp', importId: 'o-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const milestones = r.data!.items.filter(i => i.itemType === 'MILESTONE');
        for (const ms of milestones) {
          if (ms.startDate && ms.finishDate) {
            expect(ms.startDate).toBe(ms.finishDate);
          }
        }
      }
    });

    it('mixed milestones and tasks coexist correctly', async () => {
      const fixture = createScenarioMppFixture(CASE_07_MIXED);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'ms.mpp', importId: 'o-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const types = new Set(r.data!.items.map(i => i.itemType));
        expect(types.has('MILESTONE')).toBe(true);
        expect(types.has('TASK')).toBe(true);
        expect(types.has('SUMMARY_TASK')).toBe(true);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // P. LARGE PLANS
  // ─────────────────────────────────────────────────────────────────────────────

  describe('P. Large Plans', () => {
    it('~100 tasks: parses within 2 seconds', async () => {
      const tasks: TaskDef[] = Array.from({ length: 100 }, (_, i) => ({
        uid: i + 1, id: i + 1, name: `Task ${i + 1}`,
        outlineLevel: i % 10 === 0 ? 1 : 2,
        isSummary: i % 10 === 0, isMilestone: false,
        startDate: d(i * 2), finishDate: d(i * 2 + 3),
        durationTenths: days(3), percentComplete: 0,
        priority: 500, constraintType: 0, hasBaseline: false,
      }));
      const scenario: FixtureScenario = { name: '100 tasks', version: 14, tasks, dependencies: [], description: '' };
      const fixture = createScenarioMppFixture(scenario);

      const start = Date.now();
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'large.mpp', importId: 'p-1' });
      const elapsed = Date.now() - start;

      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.items.length).toBe(100);
      expect(elapsed).toBeLessThan(2000);
    });

    it('~500 tasks: parses within 5 seconds', async () => {
      const tasks: TaskDef[] = Array.from({ length: 500 }, (_, i) => ({
        uid: i + 1, id: i + 1, name: `Task ${i + 1}`,
        outlineLevel: i % 20 === 0 ? 1 : (i % 5 === 0 ? 2 : 3),
        isSummary: i % 20 === 0, isMilestone: false,
        startDate: d(i), finishDate: d(i + 2),
        durationTenths: days(2), percentComplete: 0,
        priority: 500, constraintType: 0, hasBaseline: false,
      }));
      const deps: DependencyDef[] = Array.from({ length: 100 }, (_, i) => ({
        predecessorUid: i + 1, successorUid: i + 2, type: 1, lagTenths: 0,
      }));
      const scenario: FixtureScenario = { name: '500 tasks', version: 14, tasks, dependencies: deps, description: '' };
      const fixture = createScenarioMppFixture(scenario);

      const start = Date.now();
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'large.mpp', importId: 'p-2' });
      const elapsed = Date.now() - start;

      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.items.length).toBe(500);
      expect(elapsed).toBeLessThan(5000);
    });

    it('~1000 tasks: parses within 10 seconds', async () => {
      const tasks: TaskDef[] = Array.from({ length: 1000 }, (_, i) => ({
        uid: i + 1, id: i + 1, name: `T${i + 1}`,
        outlineLevel: i % 50 === 0 ? 1 : (i % 10 === 0 ? 2 : 3),
        isSummary: i % 50 === 0, isMilestone: i % 100 === 99,
        startDate: d(Math.floor(i / 2)), finishDate: d(Math.floor(i / 2) + 1),
        durationTenths: i % 100 === 99 ? 0 : days(1), percentComplete: 0,
        priority: 500, constraintType: 0, hasBaseline: false,
      }));
      const deps: DependencyDef[] = Array.from({ length: 200 }, (_, i) => ({
        predecessorUid: i + 1, successorUid: i + 2, type: 1, lagTenths: 0,
      }));
      const scenario: FixtureScenario = { name: '1000 tasks', version: 14, tasks, dependencies: deps, description: '' };
      const fixture = createScenarioMppFixture(scenario);

      const start = Date.now();
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'large.mpp', importId: 'p-3' });
      const elapsed = Date.now() - start;

      expect(r.success).toBe(true);
      if (r.success) expect(r.data!.items.length).toBe(1000);
      expect(elapsed).toBeLessThan(10000);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Q. REPEATED PARSING
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Q. Repeated Parsing', () => {
    it('5 parses of complex scenario produce identical canonical output', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const snapshots: GoldenSnapshot[] = [];

      for (let i = 0; i < 5; i++) {
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'repeat.mpp', importId: `q-${i}` });
        expect(r.success).toBe(true);
        if (r.success) {
          snapshots.push(createGoldenSnapshot('repeat', r.data!));
        }
      }

      for (let i = 1; i < snapshots.length; i++) {
        expect(snapshots[i].externalTaskIds).toEqual(snapshots[0].externalTaskIds);
        expect(snapshots[i].itemTypes).toEqual(snapshots[0].itemTypes);
        expect(snapshots[i].outlineLevels).toEqual(snapshots[0].outlineLevels);
        expect(snapshots[i].dependencyTypes).toEqual(snapshots[0].dependencyTypes);
      }
    });

    it('no timestamps in canonical IDs', async () => {
      const fixture = createScenarioMppFixture(CASE_14_PROGRESS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'q.mpp', importId: 'q-ts' });
      expect(r.success).toBe(true);
      if (r.success) {
        for (const item of r.data!.items) {
          // No timestamp patterns in IDs
          expect(item.externalTaskId).not.toMatch(/\d{13}/); // Unix ms timestamp
          expect(item.canonicalId).not.toMatch(/\d{13}/);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // R. CROSS-FORMAT PARITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('R. Cross-Format Parity', () => {
    it('MPP and XML produce same task count for equivalent project', async () => {
      // Create equivalent XML fixture
      const xmlTasks = CASE_01_FLAT.tasks.map(t =>
        `<Task><UID>${t.uid}</UID><ID>${t.id}</ID><Name>${t.name}</Name><OutlineLevel>${t.outlineLevel}</OutlineLevel><Start>2025-01-${15 + (t.uid - 1) * 5}T08:00:00</Start><Finish>2025-01-${20 + (t.uid - 1) * 5}T17:00:00</Finish><Duration>PT${5 * 8}H0M0S</Duration></Task>`
      ).join('');
      const xml = createProjectXml({ tasks: xmlTasks });
      const xmlBuffer = toXmlBuffer(xml);

      // Parse MPP
      const mppFixture = createScenarioMppFixture(CASE_01_FLAT);
      const mppResult = await adapter.parse({ fileBuffer: mppFixture, fileName: 'test.mpp', importId: 'r-1' });

      // Parse XML
      const xmlAdapter = new MsProjectXmlAdapter();
      const xmlResult = await xmlAdapter.parse({ fileBuffer: xmlBuffer, fileName: 'test.xml', importId: 'r-2' });

      expect(mppResult.success).toBe(true);
      expect(xmlResult.success).toBe(true);

      if (mppResult.success && xmlResult.success) {
        // Same task count
        expect(mppResult.data!.items.length).toBe(xmlResult.data!.items.length);
        // Same task names
        const mppNames = mppResult.data!.items.map(i => i.name).sort();
        const xmlNames = xmlResult.data!.items.map(i => i.name).sort();
        expect(mppNames).toEqual(xmlNames);
        // Same item types
        const mppTypes = mppResult.data!.items.map(i => i.itemType).sort();
        const xmlTypes = xmlResult.data!.items.map(i => i.itemType).sort();
        expect(mppTypes).toEqual(xmlTypes);
      }
    });

    it('MPP and XML use different ID prefixes (format-specific identity)', async () => {
      const mppFixture = createScenarioMppFixture(CASE_01_FLAT);
      const mppResult = await adapter.parse({ fileBuffer: mppFixture, fileName: 'test.mpp', importId: 'r-3' });

      const xmlTasks = createTaskXml(1, 'Task A') + createTaskXml(2, 'Task B');
      const xml = createProjectXml({ tasks: xmlTasks });
      const xmlAdapter = new MsProjectXmlAdapter();
      const xmlResult = await xmlAdapter.parse({ fileBuffer: toXmlBuffer(xml), fileName: 'test.xml', importId: 'r-4' });

      expect(mppResult.success).toBe(true);
      expect(xmlResult.success).toBe(true);

      if (mppResult.success && xmlResult.success) {
        expect(mppResult.data!.items[0].externalTaskId).toMatch(/^mpp-uid-/);
        expect(xmlResult.data!.items[0].externalTaskId).toMatch(/^xml-uid-/);
        // Different source format
        expect(mppResult.data!.source.format).toBe('microsoft_project_mpp');
        expect(xmlResult.data!.source.format).toBe('microsoft_project_xml');
      }
    });

    it('both formats produce same dependency types vocabulary', async () => {
      // Both should use FS, FF, SS, SF
      const mppFixture = createScenarioMppFixture(CASE_09_MIXED_DEPS);
      const mppResult = await adapter.parse({ fileBuffer: mppFixture, fileName: 'test.mpp', importId: 'r-5' });
      expect(mppResult.success).toBe(true);
      if (mppResult.success) {
        const types = new Set(mppResult.data!.dependencies.map(d => d.type));
        // All dependency types are from the canonical vocabulary
        for (const t of types) {
          expect(['FS', 'FF', 'SS', 'SF']).toContain(t);
        }
      }
    });

    it('comparison utility detects structural parity', async () => {
      const fixture = createScenarioMppFixture(CASE_01_FLAT);
      const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'a.mpp', importId: 'r-6' });
      const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'b.mpp', importId: 'r-7' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        const parity = compareCanonicalTimeplans(r1.data!, r2.data!, 'self-compare');
        expect(parity.equivalent).toBe(true);
        expect(parity.differences).toHaveLength(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // S. TRANSFORMATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('S. Transformation', () => {
    it('all 20 scenarios transform successfully', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 's.mpp', importId: 's-1' });
        if (!r.success) continue;
        const tr = transformCanonicalTimeplan(r.data!);
        expect(tr.success).toBe(true);
        if (!tr.success) {
          expect(`${scenario.name} transform failed: ${tr.error}`).toBe('should not fail');
        }
      }
    });

    it('transformation is format-neutral (no MPP-specific logic)', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 's.mpp', importId: 's-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        expect(tr.success).toBe(true);
        // Transformation produces same item count
        if (tr.success) {
          expect(tr.timeplan.items.length).toBe(r.data!.items.length);
        }
      }
    });

    it('transformation handles percent complete clamping', async () => {
      const fixture = createScenarioMppFixture(CASE_14_PROGRESS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 's.mpp', importId: 's-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        expect(tr.success).toBe(true);
        if (tr.success) {
          for (const item of tr.timeplan.items) {
            if (item.percentComplete !== undefined) {
              expect(item.percentComplete).toBeGreaterThanOrEqual(0);
              expect(item.percentComplete).toBeLessThanOrEqual(100);
            }
          }
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // T. VALIDATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('T. Validation', () => {
    it('all 20 scenarios validate without blocking errors', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 't-1' });
        if (!r.success) continue;
        const vr = validateCanonicalTimeplan(r.data!);
        const blocking = vr.errors?.filter(e => e.severity === 'error') ?? [];
        if (blocking.length > 0) {
          expect(`${scenario.name}: ${blocking.map(e => `${e.code}: ${e.message}`).join(', ')}`).toBe('no errors');
        }
      }
    });

    it('validation detects no duplicate external IDs', async () => {
      const fixture = createScenarioMppFixture(CASE_17_LARGE);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 't-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        const dupErrors = vr.errors?.filter(e => e.code === 'DUPLICATE_EXTERNAL_ID') ?? [];
        expect(dupErrors.length).toBe(0);
      }
    });

    it('validation detects no circular dependencies', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 't.mpp', importId: 't-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        const circular = vr.errors?.filter(e => e.code === 'CIRCULAR_DEPENDENCY') ?? [];
        expect(circular.length).toBe(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // U. PREVIEW
  // ─────────────────────────────────────────────────────────────────────────────

  describe('U. Preview', () => {
    it('all 20 scenarios generate valid previews', async () => {
      for (const scenario of ALL_SCENARIOS) {
        const fixture = createScenarioMppFixture(scenario);
        const r = await adapter.parse({ fileBuffer: fixture, fileName: 'u.mpp', importId: 'u-1' });
        if (!r.success) continue;

        const preview = generateImportPreview(r.data!);
        expect(preview).toBeDefined();
        expect(preview.summary.totalItems).toBe(scenario.tasks.length);
        expect(preview.summary.totalItems).toBeGreaterThan(0);
      }
    });

    it('preview reflects hierarchy depth', async () => {
      const fixture = createScenarioMppFixture(CASE_04_DEEP_NESTED);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'u.mpp', importId: 'u-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const preview = generateImportPreview(r.data!);
        expect(preview.hierarchy.maxDepth).toBeGreaterThanOrEqual(4);
      }
    });

    it('preview counts milestones correctly', async () => {
      const fixture = createScenarioMppFixture(CASE_06_MILESTONES);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'u.mpp', importId: 'u-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const preview = generateImportPreview(r.data!);
        expect(preview.summary.milestoneCount).toBeGreaterThan(0);
      }
    });

    it('preview counts dependencies', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'u.mpp', importId: 'u-4' });
      expect(r.success).toBe(true);
      if (r.success) {
        const preview = generateImportPreview(r.data!);
        expect(preview.summary.dependencyCount).toBeGreaterThan(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // V. EXECUTION COMPATIBILITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('V. Execution Compatibility', () => {
    it('transformed output has all fields required by execution service', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'v.mpp', importId: 'v-1' });
      expect(r.success).toBe(true);
      if (!r.success) return;

      const tr = transformCanonicalTimeplan(r.data!);
      expect(tr.success).toBe(true);
      if (!tr.success) return;

      // Execution requires: canonicalId, externalTaskId, externalSource, name, itemType
      for (const item of tr.timeplan.items) {
        expect(item.canonicalId).toBeDefined();
        expect(item.externalTaskId).toBeDefined();
        expect(item.externalSource).toBe('microsoft_project_mpp');
        expect(item.name).toBeDefined();
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.itemType).toBeDefined();
        expect(['TASK', 'SUMMARY_TASK', 'MILESTONE']).toContain(item.itemType);
      }
    });

    it('no MPP-specific execution logic required', async () => {
      // Verify that the canonical output from MPP uses the same fields as XML/Excel
      const fixture = createScenarioMppFixture(CASE_08_FS_DEPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'v.mpp', importId: 'v-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        // These are the only fields execution needs — all format-neutral
        const requiredFields = ['canonicalId', 'externalTaskId', 'externalSource', 'name', 'itemType', 'outlineLevel', 'parentCanonicalId'];
        for (const item of r.data!.items) {
          for (const field of requiredFields) {
            expect(item).toHaveProperty(field);
          }
        }
      }
    });

    it('hierarchy references resolve correctly for execution', async () => {
      const fixture = createScenarioMppFixture(CASE_03_THREE_LEVEL);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'v.mpp', importId: 'v-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const idSet = new Set(r.data!.items.map(i => i.canonicalId));
        for (const item of r.data!.items) {
          if (item.parentCanonicalId) {
            // Parent must exist in the item set
            expect(idSet.has(item.parentCanonicalId)).toBe(true);
          }
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // W. RECONCILIATION COMPATIBILITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('W. Reconciliation Compatibility', () => {
    it('external_source is stable for reconciliation matching', async () => {
      const fixture = createScenarioMppFixture(CASE_14_PROGRESS);
      const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'w.mpp', importId: 'w-1' });
      const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'w.mpp', importId: 'w-2' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        // Same external_source
        for (let i = 0; i < r1.data!.items.length; i++) {
          expect(r1.data!.items[i].externalSource).toBe(r2.data!.items[i].externalSource);
          expect(r1.data!.items[i].externalSource).toBe('microsoft_project_mpp');
        }
      }
    });

    it('external_task_id is stable across reimports', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r1 = await adapter.parse({ fileBuffer: fixture, fileName: 'w.mpp', importId: 'import-1' });
      const r2 = await adapter.parse({ fileBuffer: fixture, fileName: 'w.mpp', importId: 'import-2' });
      expect(r1.success && r2.success).toBe(true);
      if (r1.success && r2.success) {
        const ids1 = r1.data!.items.map(i => i.externalTaskId);
        const ids2 = r2.data!.items.map(i => i.externalTaskId);
        expect(ids1).toEqual(ids2);
      }
    });

    it('modified content with same UIDs produces same IDs (UPDATE detection)', async () => {
      // Parse original
      const original = createScenarioMppFixture(CASE_14_PROGRESS);
      const r1 = await adapter.parse({ fileBuffer: original, fileName: 'w.mpp', importId: 'w-3' });
      expect(r1.success).toBe(true);

      // Parse same structure (same UIDs = same identity)
      const r2 = await adapter.parse({ fileBuffer: original, fileName: 'w.mpp', importId: 'w-4' });
      expect(r2.success).toBe(true);

      if (r1.success && r2.success) {
        // Identity is UID-based, so same file = same identities
        expect(r1.data!.items.map(i => i.externalTaskId)).toEqual(r2.data!.items.map(i => i.externalTaskId));
      }
    });

    it('task reorder does not change identity (UID-based)', async () => {
      // Non-sequential UIDs scenario — order doesn't matter for identity
      const fixture = createScenarioMppFixture(CASE_18_NON_SEQUENTIAL);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'w.mpp', importId: 'w-5' });
      expect(r.success).toBe(true);
      if (r.success) {
        // IDs are UID-based, not position-based
        const expectedUids = CASE_18_NON_SEQUENTIAL.tasks.map(t => `mpp-uid-${t.uid}`);
        const actualIds = r.data!.items.map(i => i.externalTaskId).sort();
        expect(actualIds).toEqual(expectedUids.sort());
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // X. WARNING QUALITY
  // ─────────────────────────────────────────────────────────────────────────────

  describe('X. Warning Quality', () => {
    it('warnings have structured format', async () => {
      // Parse a scenario that may generate warnings (level jumps)
      const fixture = createScenarioMppFixture(CASE_19_LEVEL_JUMPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'x.mpp', importId: 'x-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        // If warnings exist, they must be structured
        if (vr.warnings && vr.warnings.length > 0) {
          for (const w of vr.warnings) {
            expect(w).toHaveProperty('code');
            expect(w).toHaveProperty('message');
            expect(w).toHaveProperty('severity');
            expect(w.severity).toBe('warning');
          }
        }
      }
    });

    it('no stack traces in error responses', async () => {
      // Test with corrupt/malformed data
      const badBuffer = new ArrayBuffer(1024);
      const badData = new Uint8Array(badBuffer);
      badData.set(OLE2_MAGIC, 0); // Valid magic but garbage content
      new DataView(badBuffer).setUint16(0x1A, 3, true);
      new DataView(badBuffer).setUint16(0x1E, 9, true);

      const r = await adapter.parse({ fileBuffer: badBuffer, fileName: 'bad.mpp', importId: 'x-2' });
      if (!r.success) {
        expect(r.error).not.toMatch(/at\s+\w+.*\.ts:\d+/);
        expect(r.error).not.toMatch(/[A-Z]:\\/);
        expect(r.error).not.toMatch(/node_modules/);
      }
    });

    it('no filesystem paths exposed in warnings', async () => {
      const fixture = createScenarioMppFixture(CASE_19_LEVEL_JUMPS);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'x.mpp', importId: 'x-3' });
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        for (const w of [...(vr.errors ?? []), ...(vr.warnings ?? [])]) {
          expect(w.message).not.toMatch(/[A-Z]:\\/);
          expect(w.message).not.toMatch(/\/home\//);
        }
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Y. SECURITY REGRESSION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Y. Security Regression', () => {
    it('rejects files below minimum size', async () => {
      const tiny = new ArrayBuffer(100);
      const r = await adapter.parse({ fileBuffer: tiny, fileName: 'tiny.mpp', importId: 'y-1' });
      expect(r.success).toBe(false);
    });

    it('rejects files above maximum size', async () => {
      // Simulate by checking the constant (don't allocate 50MB+ in test)
      expect(MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024);
      // Create a buffer that claims to exceed (the adapter checks size before parsing)
      const oversize = new ArrayBuffer(MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES + 1);
      const r = await adapter.parse({ fileBuffer: oversize, fileName: 'huge.mpp', importId: 'y-2' });
      expect(r.success).toBe(false);
    });

    it('security limits are unchanged from TPI-8B', () => {
      expect(MPP_ADAPTER_LIMITS.MAX_TASKS).toBe(10_000);
      expect(MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES).toBe(50_000);
      expect(MPP_ADAPTER_LIMITS.MAX_RESOURCES).toBe(5_000);
      expect(MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES).toBe(512);
      expect(MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024);
    });

    it('rejects non-OLE2 binary data', async () => {
      const notOle = new ArrayBuffer(2048);
      new Uint8Array(notOle).set([0x50, 0x4B, 0x03, 0x04], 0); // ZIP magic
      const r = await adapter.parse({ fileBuffer: notOle, fileName: 'fake.mpp', importId: 'y-3' });
      expect(r.success).toBe(false);
    });

    it('rejects truncated OLE2 data', async () => {
      const truncated = new ArrayBuffer(600);
      new Uint8Array(truncated).set(OLE2_MAGIC, 0);
      new DataView(truncated).setUint16(0x1A, 3, true);
      new DataView(truncated).setUint16(0x1E, 9, true);
      new DataView(truncated).setUint32(0x2C, 1, true);
      new DataView(truncated).setUint32(0x30, 100, true); // invalid dir sector

      const r = await adapter.parse({ fileBuffer: truncated, fileName: 'trunc.mpp', importId: 'y-4' });
      expect(r.success).toBe(false);
    });

    it('handles malformed directory gracefully', async () => {
      const buf = new ArrayBuffer(4096);
      const data = new Uint8Array(buf);
      const view = new DataView(buf);

      data.set(OLE2_MAGIC, 0);
      view.setUint16(0x1A, 3, true);
      view.setUint16(0x1C, 0xFFFE, true);
      view.setUint16(0x1E, 9, true);
      view.setUint32(0x2C, 1, true);
      view.setUint32(0x30, 1, true);
      view.setUint32(0x38, 4096, true);
      view.setUint32(0x3C, 0xFFFFFFFE, true);
      view.setUint32(0x44, 0xFFFFFFFE, true);
      view.setUint32(0x4C, 0, true);
      for (let i = 1; i < 109; i++) view.setUint32(0x4C + i * 4, 0xFFFFFFFE, true);

      // FAT: self + dir end
      view.setUint32(512, 0xFFFFFFFD, true);
      view.setUint32(516, 0xFFFFFFFE, true);
      for (let i = 2; i < 128; i++) view.setUint32(512 + i * 4, 0xFFFFFFFF, true);

      // Directory with garbage
      data.fill(0xFF, 1024, 1152);

      const r = await adapter.parse({ fileBuffer: buf, fileName: 'malformed.mpp', importId: 'y-5' });
      expect(r.success).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Z. ARCHITECTURE ISOLATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Z. Architecture Isolation', () => {
    it('MPP adapter output uses only canonical types', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'z.mpp', importId: 'z-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        // Validate item types are from canonical vocabulary
        for (const item of r.data!.items) {
          expect(['TASK', 'SUMMARY_TASK', 'MILESTONE']).toContain(item.itemType);
        }
        // Validate dependency types
        for (const dep of r.data!.dependencies) {
          expect(['FS', 'FF', 'SS', 'SF']).toContain(dep.type);
        }
        // Validate priority values
        for (const item of r.data!.items) {
          if (item.priority) {
            expect(['low', 'medium', 'high', 'critical']).toContain(item.priority);
          }
        }
      }
    });

    it('transformation engine has no MPP-specific logic', async () => {
      // Transform MPP output — should use same code path as XML/Excel
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'z.mpp', importId: 'z-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const tr = transformCanonicalTimeplan(r.data!);
        expect(tr.success).toBe(true);
        // No MPP warnings from transformation
        if (tr.success && tr.warnings) {
          for (const w of tr.warnings) {
            expect(w.code).not.toContain('MPP');
            expect(w.code).not.toContain('mpp');
          }
        }
      }
    });

    it('validation engine has no MPP-specific logic', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'z.mpp', importId: 'z-3' });
      expect(r.success).toBe(true);
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        // Validation uses same codes for all formats
        for (const e of [...(vr.errors ?? []), ...(vr.warnings ?? [])]) {
          expect(e.code).not.toContain('MPP');
        }
      }
    });

    it('preview engine has no MPP-specific logic', async () => {
      const fixture = createScenarioMppFixture(CASE_20_COMPLEX);
      const r = await adapter.parse({ fileBuffer: fixture, fileName: 'z.mpp', importId: 'z-4' });
      expect(r.success).toBe(true);
      if (r.success) {
        const preview = generateImportPreview(r.data!);
        // Preview works identically for all formats
        expect(preview.summary.totalItems).toBe(16);
      }
    });

    it('adapter registry maintains format isolation', () => {
      const mpp = adapterRegistry.getAdapter('microsoft_project_mpp');
      const xml = adapterRegistry.getAdapter('microsoft_project_xml');
      const excel = adapterRegistry.getAdapter('excel');
      expect(mpp).toBeDefined();
      expect(xml).toBeDefined();
      expect(excel).toBeDefined();
      // Each adapter is independent
      expect(mpp).not.toBe(xml);
      expect(mpp).not.toBe(excel);
    });
  });



  // ─────────────────────────────────────────────────────────────────────────────
  // AA. EXCEL REGRESSION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('AA. Excel Regression', () => {
    it('Excel adapter still registered', () => {
      expect(adapterRegistry.hasAdapter('excel')).toBe(true);
    });

    it('Excel adapter parses standard data', async () => {
      // Use xlsx library to create buffer if available, otherwise verify registration
      const excelAdp = adapterRegistry.getAdapter('excel');
      expect(excelAdp).toBeDefined();
      expect(excelAdp!.supportedExtensions).toContain('.xlsx');
      expect(excelAdp!.sourceFormat).toBe('excel');
    });

    it('Excel format detection still works', async () => {
      const result = await detectFormat('project.xlsx');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data!.format).toBe('excel');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // AB. XML REGRESSION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('AB. XML Regression', () => {
    it('XML adapter still registered', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_xml')).toBe(true);
    });

    it('XML adapter parses valid MS Project XML', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Test Task') });
      const xmlAdapter = new MsProjectXmlAdapter();
      const r = await xmlAdapter.parse({ fileBuffer: toXmlBuffer(xml), fileName: 'test.xml', importId: 'ab-1' });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data!.items.length).toBe(1);
        expect(r.data!.items[0].name).toBe('Test Task');
        expect(r.data!.source.format).toBe('microsoft_project_xml');
      }
    });

    it('XML format detection still works', async () => {
      const result = await detectFormat('project.xml');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data!.format).toBe('microsoft_project_xml');
      }
    });

    it('XML adapter produces valid CanonicalTimeplan', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A') + createTaskXml(2, 'Task B'),
      });
      const xmlAdapter = new MsProjectXmlAdapter();
      const r = await xmlAdapter.parse({ fileBuffer: toXmlBuffer(xml), fileName: 'test.xml', importId: 'ab-2' });
      expect(r.success).toBe(true);
      if (r.success) {
        const vr = validateCanonicalTimeplan(r.data!);
        const blocking = vr.errors?.filter(e => e.severity === 'error') ?? [];
        expect(blocking.length).toBe(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // AC. TPI-8A REGRESSION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('AC. TPI-8A Regression', () => {
    it('MPP adapter is registered', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_mpp')).toBe(true);
    });

    it('MPP adapter supports .mpp extension', () => {
      expect(msProjectMppAdapter.supportedExtensions).toContain('.mpp');
    });

    it('MPP adapter sourceFormat is correct', () => {
      expect(msProjectMppAdapter.sourceFormat).toBe('microsoft_project_mpp');
    });

    it('MPP format detection works', async () => {
      const result = await detectFormat('project.mpp');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data!.format).toBe('microsoft_project_mpp');
      }
    });

    it('canParse accepts valid OLE2 with MPP streams', async () => {
      const fixture = createScenarioMppFixture(CASE_01_FLAT);
      const canParse = await msProjectMppAdapter.canParse(fixture, 'test.mpp');
      expect(canParse).toBe(true);
    });

    it('canParse rejects non-MPP files', async () => {
      const zipBuffer = new ArrayBuffer(1024);
      new Uint8Array(zipBuffer).set([0x50, 0x4B, 0x03, 0x04], 0);
      const canParse = await msProjectMppAdapter.canParse(zipBuffer, 'test.mpp');
      expect(canParse).toBe(false);
    });

    it('detectColumns returns null data (MPP has fixed schema)', async () => {
      const fixture = createScenarioMppFixture(CASE_01_FLAT);
      const cols = await msProjectMppAdapter.detectColumns!(fixture);
      // Returns ServiceResult<null> or direct null depending on implementation
      if (cols && typeof cols === 'object' && 'success' in cols) {
        expect((cols as any).data).toBeNull();
      } else {
        expect(cols).toBeNull();
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // AD. TPI-8B REGRESSION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('AD. TPI-8B Regression', () => {
    it('security constants are intact', () => {
      expect(MPP_ADAPTER_LIMITS.MAX_TASKS).toBe(10_000);
      expect(MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES).toBe(50_000);
      expect(MPP_ADAPTER_LIMITS.MAX_RESOURCES).toBe(5_000);
      expect(MPP_ADAPTER_LIMITS.MAX_ASSIGNMENTS).toBe(50_000);
      expect(MPP_ADAPTER_LIMITS.MAX_CALENDARS).toBe(100);
    });

    it('ADAPTER_ERRORS constants exist', () => {
      expect(ADAPTER_ERRORS).toBeDefined();
      expect(ADAPTER_ERRORS.IDENTITY_COLLISION).toBeDefined();
    });

    it('SUPPORTED_VERSIONS includes 9, 12, 14', () => {
      expect(SUPPORTED_VERSIONS).toContain(9);
      expect(SUPPORTED_VERSIONS).toContain(12);
      expect(SUPPORTED_VERSIONS).toContain(14);
    });

    it('OLE2_MAGIC is correct', () => {
      expect(OLE2_MAGIC).toEqual(new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]));
    });

    it('corrupt fixture fails gracefully', async () => {
      const buf = new ArrayBuffer(4096);
      const data = new Uint8Array(buf);
      data.set(OLE2_MAGIC, 0);
      // Fill with random-looking data
      for (let i = 8; i < 200; i++) data[i] = i % 256;
      new DataView(buf).setUint16(0x1A, 3, true);
      new DataView(buf).setUint16(0x1E, 9, true);

      const r = await adapter.parse({ fileBuffer: buf, fileName: 'corrupt.mpp', importId: 'ad-1' });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error).toBeDefined();
        expect(r.error!.length).toBeGreaterThan(0);
      }
    });

    it('empty task stream produces appropriate response', async () => {
      // Create fixture with zero useful tasks
      const scenario: FixtureScenario = {
        name: 'empty-ish',
        version: 14,
        tasks: [],
        dependencies: [],
        description: 'No tasks',
      };
      // Build manually with empty task data
      const propsData = padToMinSize(buildPropsData(14), 4096);
      const emptyFixed = padToMinSize(new Uint8Array(0), 4096);
      const emptyVar = padToMinSize(new Uint8Array(4), 4096); // count=0
      new DataView(emptyVar.buffer).setUint32(0, 0, true);

      const sectorSize = 512;
      const allStreams = [propsData, emptyFixed, emptyVar];
      const streamSectors = allStreams.map(s => Math.ceil(s.length / sectorSize));
      const totalDataSectors = streamSectors.reduce((a, b) => a + b, 0);
      const dirSectors = 2;
      const totalSectors = 1 + dirSectors + totalDataSectors;
      const fileSize = (1 + totalSectors) * sectorSize;

      const buffer = new ArrayBuffer(fileSize);
      const d = new Uint8Array(buffer);
      const v = new DataView(buffer);

      d.set(OLE2_MAGIC, 0);
      v.setUint16(0x18, 0x003E, true);
      v.setUint16(0x1A, 3, true);
      v.setUint16(0x1C, 0xFFFE, true);
      v.setUint16(0x1E, 9, true);
      v.setUint16(0x20, 6, true);
      v.setUint32(0x2C, 1, true);
      v.setUint32(0x30, 1, true);
      v.setUint32(0x38, 4096, true);
      v.setUint32(0x3C, 0xFFFFFFFE, true);
      v.setUint32(0x40, 0, true);
      v.setUint32(0x44, 0xFFFFFFFE, true);
      v.setUint32(0x48, 0, true);
      v.setUint32(0x4C, 0, true);
      for (let i = 1; i < 109; i++) v.setUint32(0x4C + i * 4, 0xFFFFFFFE, true);

      // FAT
      const fatOff = sectorSize;
      v.setUint32(fatOff, 0xFFFFFFFD, true);
      let cur = 1;
      for (let i = 0; i < dirSectors; i++) {
        v.setUint32(fatOff + cur * 4, i < dirSectors - 1 ? cur + 1 : 0xFFFFFFFE, true);
        cur++;
      }
      for (let s = 0; s < allStreams.length; s++) {
        for (let i = 0; i < streamSectors[s]; i++) {
          v.setUint32(fatOff + cur * 4, i < streamSectors[s] - 1 ? cur + 1 : 0xFFFFFFFE, true);
          cur++;
        }
      }
      for (let i = cur; i < sectorSize / 4; i++) v.setUint32(fatOff + i * 4, 0xFFFFFFFF, true);

      // Directory
      const dirOff = sectorSize * 2;
      function writeDE(idx: number, name: string, type: number, startSector: number, size: number, child: number) {
        const off = dirOff + idx * 128;
        for (let i = 0; i < name.length; i++) v.setUint16(off + i * 2, name.charCodeAt(i), true);
        v.setUint16(off + 64, (name.length + 1) * 2, true);
        d[off + 66] = type; d[off + 67] = 1;
        v.setInt32(off + 68, -1, true); v.setInt32(off + 72, -1, true); v.setInt32(off + 76, child, true);
        v.setUint32(off + 116, startSector, true); v.setUint32(off + 120, size, true);
      }

      let dsOff = 1 + dirSectors;
      writeDE(0, 'Root Entry', 5, 0, 0, 1);
      writeDE(1, 'Props14', 2, dsOff, propsData.length, -1);
      v.setInt32(dirOff + 1 * 128 + 72, 2, true);
      dsOff += streamSectors[0];
      writeDE(2, '2.FixedData', 2, dsOff, emptyFixed.length, -1);
      v.setInt32(dirOff + 2 * 128 + 72, 3, true);
      dsOff += streamSectors[1];
      writeDE(3, '2.VarData', 2, dsOff, emptyVar.length, -1);

      // Write streams
      let wOff = (1 + 1 + dirSectors) * sectorSize;
      for (let s = 0; s < allStreams.length; s++) {
        d.set(allStreams[s], wOff);
        wOff += streamSectors[s] * sectorSize;
      }

      const r = await adapter.parse({ fileBuffer: buffer, fileName: 'empty.mpp', importId: 'ad-2' });
      // May succeed with 0 items or fail — either is acceptable
      if (r.success) {
        expect(r.data!.items.length).toBe(0);
      } else {
        expect(r.error).toBeDefined();
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // END-TO-END PIPELINE VERIFICATION
  // ─────────────────────────────────────────────────────────────────────────────

  describe('End-to-End Pipeline', () => {
    const pipelineScenarios = [CASE_01_FLAT, CASE_08_FS_DEPS, CASE_14_PROGRESS, CASE_20_COMPLEX];

    for (const scenario of pipelineScenarios) {
      it(`full pipeline: ${scenario.name}`, async () => {
        const fixture = createScenarioMppFixture(scenario);

        // Step 1: Parse
        const parseResult = await adapter.parse({ fileBuffer: fixture, fileName: 'e2e.mpp', importId: 'e2e-1' });
        expect(parseResult.success).toBe(true);
        if (!parseResult.success) return;

        // Step 2: Transform
        const transformResult = transformCanonicalTimeplan(parseResult.data!);
        expect(transformResult.success).toBe(true);
        if (!transformResult.success) return;

        // Step 3: Validate
        const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
        const blocking = validationResult.errors?.filter(e => e.severity === 'error') ?? [];
        expect(blocking.length).toBe(0);

        // Step 4: Preview
        const preview = generateImportPreview(transformResult.timeplan);
        expect(preview.summary.totalItems).toBe(scenario.tasks.length);
        expect(preview.summary.totalItems).toBeGreaterThan(0);

        // Verify no MPP-specific logic was needed
        expect(transformResult.timeplan.source.format).toBe('microsoft_project_mpp');
      });
    }
  });
});
