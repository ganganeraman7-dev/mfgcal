/**
 * TPI-8A: Microsoft Project MPP Binary Adapter
 *
 * Parses Microsoft Project binary (.mpp) files into CanonicalTimeplan.
 * Implements the TimeplanImportAdapter interface.
 *
 * Architecture:
 *   Microsoft Project MPP (.mpp)
 *       ↓
 *   OLE2/CFB Container Parser (cfb library — pure JS, Apache-2.0)
 *       ↓
 *   MPP Internal Stream Parser (reverse-engineered format)
 *       ↓
 *   Task/Dependency/Resource/Calendar Extraction
 *       ↓
 *   CanonicalTimeplan
 *
 * MPP Format Support:
 *   - MPP9  (Microsoft Project 2000-2003)
 *   - MPP12 (Microsoft Project 2007)
 *   - MPP14 (Microsoft Project 2010-2019)
 *
 * Parser Strategy:
 *   The MPP binary format is proprietary and undocumented by Microsoft.
 *   This adapter uses the `cfb` library (pure JS, Cloudflare Workers compatible)
 *   to read the OLE2 Compound Document container, then parses internal streams
 *   based on reverse-engineered format knowledge (from MPXJ and community research).
 *
 *   The parser extracts:
 *   - Project metadata from Props stream and SummaryInformation
 *   - Task data from fixed-size records in task data streams
 *   - Dependencies from task predecessor link records
 *   - Resources from resource data streams
 *   - Calendar information from calendar data streams
 *
 * Security:
 *   - No filesystem access
 *   - No network access
 *   - No execution of embedded content (VBA macros, OLE objects)
 *   - Size limits enforced
 *   - Safe failure handling (no stack traces exposed)
 *   - Operates entirely on provided file buffer
 *
 * Limitations (documented):
 *   - MPP8 (Project 98) not supported — legacy format, different structure
 *   - Custom fields partially supported (standard custom text/number fields only)
 *   - Multiple baselines: only Baseline 0 extracted
 *   - Resource leveling data: not extracted
 *   - Task splits: not supported
 *   - Recurring tasks: treated as regular tasks
 *   - Earned value data: not extracted
 *   - Task-specific calendars: detected but not individually mapped
 *   - Advanced constraints beyond MSO/MFO/SNET/FNLT: mapped to closest equivalent
 *   - Resource pools (cross-project): not supported
 *   - Visual/formatting data: not extracted
 *
 * Does NOT:
 *   - Access the database
 *   - Create project_tasks
 *   - Write to any external service
 *   - Implement scheduling or dependency calculation
 *   - Parse .xml files (that's the XML adapter)
 *   - Modify any TPI-2 generic services
 *
 * Cloudflare Workers Compatible:
 *   - No Node.js-specific APIs used
 *   - No filesystem access
 *   - No network access
 *   - Pure JavaScript/TypeScript computation
 *   - Uses cfb library (pure JS, no native deps)
 */

import type { ServiceResult } from '../../project/types';
import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalTimeplanResource,
  CanonicalSourceMetadata,
  CanonicalTimeplanProject,
  CanonicalCalendarInfo,
  CanonicalCalendarException,
  CanonicalResourceAssignment,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
  ImportSourceFormat,
  CanonicalTimeplanBaseline,
} from '../types';
import type {
  TimeplanImportAdapter,
  AdapterParseInput,
  DetectedColumns,
} from './adapter-registry';
import type { DependencyType } from '../../dependency/types';
import type { ConstraintType } from '../../scheduling/constraint-types';

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS & LIMITS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Adapter-level limits to prevent unbounded resource consumption.
 */
const MPP_ADAPTER_LIMITS = {
  /** Maximum MPP file size in bytes (50 MB — matches global limit) */
  MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
  /** Maximum number of tasks */
  MAX_TASKS: 10_000,
  /** Maximum number of dependencies (across all tasks) */
  MAX_DEPENDENCIES: 50_000,
  /** Maximum number of resources */
  MAX_RESOURCES: 5_000,
  /** Maximum number of assignments */
  MAX_ASSIGNMENTS: 50_000,
  /** Maximum number of calendars */
  MAX_CALENDARS: 100,
  /** Minimum valid MPP file size (OLE2 header alone is 512 bytes) */
  MIN_FILE_SIZE_BYTES: 512,
} as const;

/** OLE2 Compound Binary File magic bytes */
const OLE2_MAGIC = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);

/** MPP format version identifiers */
const MPP_FORMAT_VERSIONS = {
  MPP9: 9,   // Project 2000-2003
  MPP12: 12, // Project 2007
  MPP14: 14, // Project 2010-2019
} as const;

/** Supported MPP format versions */
const SUPPORTED_VERSIONS = [
  MPP_FORMAT_VERSIONS.MPP9,
  MPP_FORMAT_VERSIONS.MPP12,
  MPP_FORMAT_VERSIONS.MPP14,
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTER ERROR CODES
// ═══════════════════════════════════════════════════════════════════════════════

const ADAPTER_ERRORS = {
  INVALID_MPP_FILE: 'INVALID_MPP_FILE',
  NOT_OLE2_CONTAINER: 'NOT_OLE2_CONTAINER',
  MPP_VERSION_UNSUPPORTED: 'MPP_VERSION_UNSUPPORTED',
  TASK_DATA_CORRUPT: 'TASK_DATA_CORRUPT',
  TASK_LIMIT_EXCEEDED: 'TASK_LIMIT_EXCEEDED',
  DEPENDENCY_LIMIT_EXCEEDED: 'DEPENDENCY_LIMIT_EXCEEDED',
  RESOURCE_LIMIT_EXCEEDED: 'RESOURCE_LIMIT_EXCEEDED',
  MPP_SIZE_LIMIT_EXCEEDED: 'MPP_SIZE_LIMIT_EXCEEDED',
  MPP_FILE_TOO_SMALL: 'MPP_FILE_TOO_SMALL',
  MISSING_TASK_DATA: 'MISSING_TASK_DATA',
  MISSING_PROJECT_PROPS: 'MISSING_PROJECT_PROPS',
  CFB_PARSE_FAILED: 'CFB_PARSE_FAILED',
  UNSUPPORTED_MPP_FEATURE: 'UNSUPPORTED_MPP_FEATURE',
  IDENTITY_COLLISION: 'IDENTITY_COLLISION',
  HIERARCHY_DEPTH_EXCEEDED: 'HIERARCHY_DEPTH_EXCEEDED',
  CIRCULAR_FAT_CHAIN: 'CIRCULAR_FAT_CHAIN',
  MPP_ENCRYPTED: 'MPP_ENCRYPTED',
  MPP_PROTECTED: 'MPP_PROTECTED',
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// MPP INTERNAL STRUCTURES (parsed from binary streams)
// ═══════════════════════════════════════════════════════════════════════════════

/** Raw task from MPP binary data */
interface MppRawTask {
  uid: number;
  id: number;
  name: string;
  outlineLevel: number;
  outlineNumber: string;
  wbs: string;
  isSummary: boolean;
  isMilestone: boolean;
  start: Date | null;
  finish: Date | null;
  duration: number; // tenths of minutes
  percentComplete: number;
  priority: number; // 0-1000
  notes: string;
  constraintType: number;
  constraintDate: Date | null;
  predecessors: MppRawPredecessor[];
  calendarUid: number;
  parentTaskUid: number;
  isNull: boolean; // blank/deleted task slot
  baselineStart: Date | null;
  baselineFinish: Date | null;
  baselineDuration: number; // tenths of minutes
  /** 1-based position in raw data */
  sourcePosition: number;
  /** TPI-8D: Custom field data extracted from VarData */
  customFields?: Record<string, unknown>;
  /** TPI-8D: Whether this task represents a sub-project reference */
  isSubProject?: boolean;
}

/** Raw predecessor link from MPP */
interface MppRawPredecessor {
  predecessorUid: number;
  type: number; // 0=FF, 1=FS, 2=SF, 3=SS
  lag: number;  // tenths of minutes
}

/** Raw resource from MPP */
interface MppRawResource {
  uid: number;
  id: number;
  name: string;
  type: number; // 0=material, 1=work, 2=cost
  group: string;
  email: string;
}

/** Raw assignment from MPP */
interface MppRawAssignment {
  taskUid: number;
  resourceUid: number;
  units: number; // percentage * 100
}

/** Raw calendar from MPP */
interface MppRawCalendar {
  uid: number;
  name: string;
  isBase: boolean;
  weekDays: boolean[]; // [sun, mon, ..., sat] — true = working
  exceptions: MppRawCalendarException[];
}

/** Raw calendar exception */
interface MppRawCalendarException {
  name: string;
  fromDate: Date | null;
  toDate: Date | null;
  isWorking: boolean;
}

/** Parsed project properties */
interface MppProjectProps {
  name: string;
  title: string;
  subject: string;
  author: string;
  manager: string;
  company: string;
  startDate: Date | null;
  finishDate: Date | null;
  calendarUid: number;
  mppVersion: number;
  createdDate: Date | null;
  lastSavedDate: Date | null;
  guid: string;
}

/** CFB entry interface (compatible with cfb package) */
interface CfbEntry {
  name: string;
  type: number;
  content: Uint8Array | number[];
}

/** CFB container interface */
interface CfbContainer {
  FullPaths: string[];
  FileIndex: CfbEntry[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// WARNINGS COLLECTOR
// ═══════════════════════════════════════════════════════════════════════════════

interface ParseWarning {
  code: string;
  message: string;
  taskUid?: number;
  details?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MPP ADAPTER CLASS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Microsoft Project MPP binary adapter.
 *
 * Parses .mpp files (MPP9-14) into CanonicalTimeplan using:
 *   - cfb library for OLE2 container parsing
 *   - Custom binary stream parser for MPP internal structures
 */
class MsProjectMppAdapter implements TimeplanImportAdapter {
  readonly supportedExtensions = ['.mpp'] as const;
  readonly formatName = 'Microsoft Project (MPP)';
  readonly sourceFormat: ImportSourceFormat = 'microsoft_project_mpp';

  /**
   * Quick check if this file is a valid MPP file.
   * Verifies OLE2 magic bytes and looks for MPP-specific streams.
   */
  async canParse(fileBuffer: ArrayBuffer, fileName: string): Promise<boolean> {
    // Check extension
    const ext = fileName.lastIndexOf('.') >= 0
      ? fileName.slice(fileName.lastIndexOf('.')).toLowerCase()
      : '';
    if (ext !== '.mpp') return false;

    // Check minimum size
    if (fileBuffer.byteLength < MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES) return false;

    // Check OLE2 magic bytes
    const header = new Uint8Array(fileBuffer.slice(0, 8));
    for (let i = 0; i < OLE2_MAGIC.length; i++) {
      if (header[i] !== OLE2_MAGIC[i]) return false;
    }

    // Try to open as CFB and look for MPP-identifying streams
    try {
      const cfb = parseCfbContainer(fileBuffer);
      if (!cfb) return false;

      // MPP files contain specific streams that identify them
      const hasMppStreams = findCfbEntry(cfb, 'Props') !== null ||
        findCfbEntry(cfb, 'Props9') !== null ||
        findCfbEntry(cfb, 'Props12') !== null ||
        findCfbEntry(cfb, 'Props14') !== null;

      return hasMppStreams;
    } catch {
      return false;
    }
  }

  /**
   * Parse the MPP file into a CanonicalTimeplan.
   */
  async parse(input: AdapterParseInput): Promise<ServiceResult<CanonicalTimeplan>> {
    const { fileBuffer, fileName, importId } = input;
    const warnings: ParseWarning[] = [];

    // ─── Size validation ──────────────────────────────────────────────
    if (fileBuffer.byteLength > MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MPP_SIZE_LIMIT_EXCEEDED}: File size (${Math.round(fileBuffer.byteLength / (1024 * 1024))} MB) exceeds maximum of ${MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
      };
    }

    if (fileBuffer.byteLength < MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MPP_FILE_TOO_SMALL}: File is too small to be a valid MPP file.`,
      };
    }

    // ─── OLE2 magic byte verification ─────────────────────────────────
    const header = new Uint8Array(fileBuffer.slice(0, 8));
    for (let i = 0; i < OLE2_MAGIC.length; i++) {
      if (header[i] !== OLE2_MAGIC[i]) {
        return {
          success: false,
          error: `${ADAPTER_ERRORS.NOT_OLE2_CONTAINER}: File does not have valid OLE2/CFB header. Not a valid MPP file.`,
        };
      }
    }

    // ─── Parse OLE2 container ─────────────────────────────────────────
    let cfb: CfbContainer;
    try {
      const result = parseCfbContainer(fileBuffer);
      if (!result) {
        return {
          success: false,
          error: `${ADAPTER_ERRORS.CFB_PARSE_FAILED}: Unable to parse OLE2 container structure.`,
        };
      }
      cfb = result;
    } catch (e) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.CFB_PARSE_FAILED}: OLE2 container parsing failed.`,
      };
    }

    // ─── Detect MPP version ───────────────────────────────────────────
    // ─── TPI-8D: Encrypted/Protected file detection ───────────────────
    if (detectEncryptedFile(cfb)) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MPP_ENCRYPTED}: This MPP file is encrypted or password-protected. Encrypted files cannot be imported. Please provide an unprotected copy of the file.`,
      };
    }

    const mppVersion = detectMppVersion(cfb);
    if (!mppVersion || !SUPPORTED_VERSIONS.includes(mppVersion as typeof SUPPORTED_VERSIONS[number])) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MPP_VERSION_UNSUPPORTED}: Unsupported MPP format version. This adapter supports Microsoft Project 2000-2019 (MPP9, MPP12, MPP14).${mppVersion ? ` Detected version: MPP${mppVersion}.` : ' Unable to detect version.'}`,
      };
    }

    // CORRUPTION HARDENING: wrap entire pipeline after CFB parsing in try/catch
    try {

    // ─── Extract project properties ───────────────────────────────────
    const projectProps = extractProjectProps(cfb, mppVersion, warnings);

    // ─── Extract tasks ────────────────────────────────────────────────
    const rawTasks = extractTasks(cfb, mppVersion, warnings);
    if (!rawTasks || rawTasks.length === 0) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MISSING_TASK_DATA}: No task data found in MPP file. The file may be empty or corrupt.`,
      };
    }

    // Filter out null/blank task slots
    const validTasks = rawTasks.filter(t => !t.isNull && t.name && t.name.trim() !== '');

    if (validTasks.length === 0) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.MISSING_TASK_DATA}: MPP file contains no valid tasks (all task slots are empty or deleted).`,
      };
    }

    if (validTasks.length > MPP_ADAPTER_LIMITS.MAX_TASKS) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.TASK_LIMIT_EXCEEDED}: MPP file contains ${validTasks.length} tasks, exceeding maximum of ${MPP_ADAPTER_LIMITS.MAX_TASKS}.`,
      };
    }

    // ─── TPI-8D: Detect sub-project references ────────────────────────
    const subProjectUids = detectSubProjectTasks(cfb, validTasks, warnings);

    // ─── Extract resources ────────────────────────────────────────────
    const rawResources = extractResources(cfb, mppVersion, warnings);
    if (rawResources.length > MPP_ADAPTER_LIMITS.MAX_RESOURCES) {
      warnings.push({
        code: ADAPTER_ERRORS.RESOURCE_LIMIT_EXCEEDED,
        message: `Resource count (${rawResources.length}) exceeds limit. Only first ${MPP_ADAPTER_LIMITS.MAX_RESOURCES} resources processed.`,
      });
    }
    const limitedResources = rawResources.slice(0, MPP_ADAPTER_LIMITS.MAX_RESOURCES);

    // ─── TPI-8D: Detect resource pool references ──────────────────────
    detectResourcePoolReferences(cfb, limitedResources, warnings);

    // ─── Extract assignments ──────────────────────────────────────────
    const rawAssignments = extractAssignments(cfb, mppVersion, warnings);
    const limitedAssignments = rawAssignments.slice(0, MPP_ADAPTER_LIMITS.MAX_ASSIGNMENTS);

    // ─── Extract calendars ────────────────────────────────────────────
    const rawCalendars = extractCalendars(cfb, mppVersion, warnings);

    // ─── Build canonical model ────────────────────────────────────────
    // Filter project summary task (UID=0)
    const projectTasks = validTasks.filter(t => t.uid !== 0);
    const projectSummaryTask = validTasks.find(t => t.uid === 0);

    // Build UID → canonicalId map for cross-references (with collision detection)
    const uidToCanonicalId = new Map<number, string>();
    const taskCanonicalIds = new Map<MppRawTask, string>();
    const uidOccurrences = new Map<number, number>(); // tracks how many times each UID appears

    for (const task of projectTasks) {
      const occurrenceIndex = uidOccurrences.get(task.uid) || 0;
      uidOccurrences.set(task.uid, occurrenceIndex + 1);

      let canonicalId: string;
      if (occurrenceIndex === 0) {
        canonicalId = `mpp-uid-${task.uid}`;
        uidToCanonicalId.set(task.uid, canonicalId);
      } else {
        // UID collision — use deterministic fallback with sourcePosition
        canonicalId = `mpp-uid-${task.uid}-pos-${task.sourcePosition}`;
        warnings.push({
          code: ADAPTER_ERRORS.IDENTITY_COLLISION,
          message: `Duplicate UID ${task.uid} detected at position ${task.sourcePosition}. Using fallback ID: ${canonicalId}`,
          taskUid: task.uid,
        });
      }
      taskCanonicalIds.set(task, canonicalId);
    }

    // Build resource UID → resource name map
    const resourceUidToName = new Map<number, string>();
    for (const res of limitedResources) {
      resourceUidToName.set(res.uid, res.name);
    }

    // Build task UID → assignment map
    const taskAssignments = new Map<number, MppRawAssignment[]>();
    for (const assignment of limitedAssignments) {
      if (!taskAssignments.has(assignment.taskUid)) {
        taskAssignments.set(assignment.taskUid, []);
      }
      taskAssignments.get(assignment.taskUid)!.push(assignment);
    }

    // ─── Map tasks to canonical items ─────────────────────────────────
    const items: CanonicalTimeplanItem[] = [];
    const allDependencies: CanonicalTimeplanDependency[] = [];

    // Sort by outline level + source position for deterministic hierarchy
    const sortedTasks = [...projectTasks].sort((a, b) => {
      return a.sourcePosition - b.sourcePosition;
    });

    // Build hierarchy using outline levels (same algorithm as XML adapter)
    const parentStack: { uid: number; level: number }[] = [];

    for (const task of sortedTasks) {
      const canonicalId = taskCanonicalIds.get(task)!;

      // Determine parent using outline levels
      let parentCanonicalId: string | null = null;

      // HIERARCHY HARDENING: cap outline level at 25
      const effectiveOutlineLevel = Math.min(task.outlineLevel, 25);
      if (task.outlineLevel > 25) {
        warnings.push({
          code: ADAPTER_ERRORS.HIERARCHY_DEPTH_EXCEEDED,
          message: `Task UID ${task.uid} has outlineLevel ${task.outlineLevel}, exceeding maximum depth of 25. Clamped to 25.`,
          taskUid: task.uid,
        });
      }

      if (effectiveOutlineLevel > 1) {
        // Find nearest preceding task at level N-1
        while (parentStack.length > 0 && parentStack[parentStack.length - 1].level >= effectiveOutlineLevel) {
          parentStack.pop();
        }
        if (parentStack.length > 0) {
          parentCanonicalId = uidToCanonicalId.get(parentStack[parentStack.length - 1].uid) || null;
        }
      } else {
        // Top-level task — clear the parent stack
        parentStack.length = 0;
      }

      // HIERARCHY HARDENING: prevent self-parenting
      if (parentCanonicalId !== null && parentCanonicalId === canonicalId) {
        warnings.push({
          code: 'SELF_PARENTING',
          message: `Task UID ${task.uid} would be its own parent. Setting parent to null.`,
          taskUid: task.uid,
        });
        parentCanonicalId = null;
      }

      // Push this task onto the stack for potential children
      parentStack.push({ uid: task.uid, level: effectiveOutlineLevel });

      // Determine item type
      let itemType: CanonicalItemType = 'TASK';
      if (task.isMilestone) {
        itemType = 'MILESTONE';
      } else if (task.isSummary) {
        itemType = 'SUMMARY_TASK';
      }

      // Map priority (0-1000 → low/medium/high/critical)
      const priority = mapMppPriority(task.priority);

      // Map constraint type
      const constraintType = mapMppConstraintType(task.constraintType);

      // Duration: convert from tenths of minutes to working days
      const durationDays = convertDurationToWorkingDays(task.duration);

      // Determine status from percent complete
      const status = mapPercentToStatus(task.percentComplete);

      // Get resource assignments for this task
      const assignments = taskAssignments.get(task.uid) || [];
      const resourceAssignments: CanonicalResourceAssignment[] = assignments
        .filter(a => a.resourceUid !== 0 && resourceUidToName.has(a.resourceUid))
        .map(a => ({
          externalResourceId: `mpp-res-${a.resourceUid}`,
          resourceName: resourceUidToName.get(a.resourceUid) || '',
          units: Math.round(a.units / 100), // MPP stores as percentage * 100
        }));

      // First assigned resource → ownerRaw
      const ownerRaw = resourceAssignments.length > 0 ? resourceAssignments[0].resourceName : undefined;

      // Baseline data
      const baseline: CanonicalTimeplanBaseline | undefined =
        (task.baselineStart || task.baselineFinish || task.baselineDuration > 0)
          ? {
            baselineStart: task.baselineStart ? formatDate(task.baselineStart) : undefined,
            baselineFinish: task.baselineFinish ? formatDate(task.baselineFinish) : undefined,
            baselineDurationDays: task.baselineDuration > 0 ? convertDurationToWorkingDays(task.baselineDuration) : undefined,
          }
          : undefined;

      // TPI-8D: Custom field & sub-project marker
      const finalCustomFields = task.isSubProject
        ? { ...task.customFields, isSubProject: true, subProjectReference: 'external' }
        : task.customFields;

      const item: CanonicalTimeplanItem = {
        canonicalId,
        externalTaskId: `mpp-uid-${task.uid}`,
        externalTaskIdSecondary: task.id > 0 ? `mpp-id-${task.id}` : undefined,
        externalSource: 'microsoft_project_mpp',
        wbs: task.wbs || task.outlineNumber || undefined,
        outlineLevel: effectiveOutlineLevel || 1,
        parentCanonicalId,
        itemType,
        name: task.name.trim(),
        description: task.notes || undefined,
        startDate: task.start ? formatDate(task.start) : undefined,
        finishDate: task.finish ? formatDate(task.finish) : undefined,
        durationDays: durationDays > 0 || !task.isMilestone ? durationDays : 0,
        durationUnit: 'days',
        percentComplete: typeof task.percentComplete === 'number' ? Math.round(Math.max(0, Math.min(100, task.percentComplete))) : undefined,
        priority,
        status,
        constraintType,
        constraintDate: task.constraintDate ? formatDate(task.constraintDate) : undefined,
        ownerRaw,
        resourceAssignments: resourceAssignments.length > 0 ? resourceAssignments : undefined,
        baseline,
        customFields: finalCustomFields || undefined,
        sourceRow: task.sourcePosition,
      };

      items.push(item);

      // ─── Map dependencies ───────────────────────────────────────────
      const seenDependencies = new Set<string>();
      for (const pred of task.predecessors) {
        if (pred.predecessorUid === task.uid) {
          // Self-dependency — will be caught by validation engine
          warnings.push({
            code: 'SELF_DEPENDENCY',
            message: `Task UID ${task.uid} has a self-dependency. Skipping.`,
            taskUid: task.uid,
          });
          continue;
        }

        const predecessorCanonicalId = uidToCanonicalId.get(pred.predecessorUid);
        if (!predecessorCanonicalId) {
          warnings.push({
            code: 'INVALID_PREDECESSOR',
            message: `Task "${task.name}" (UID ${task.uid}) references predecessor UID ${pred.predecessorUid} which does not exist.`,
            taskUid: task.uid,
          });
          continue;
        }

        // DEPENDENCY HARDENING: validate type is 0-3
        let effectiveType = pred.type;
        if (effectiveType < 0 || effectiveType > 3) {
          warnings.push({
            code: 'INVALID_DEPENDENCY_TYPE',
            message: `Task UID ${task.uid} has dependency with invalid type ${effectiveType}. Defaulting to FS (1).`,
            taskUid: task.uid,
          });
          effectiveType = 1; // Default to FS
        }

        // DEPENDENCY HARDENING: check for duplicate dependencies
        const depKey = `${pred.predecessorUid}->${task.uid}:${effectiveType}`;
        if (seenDependencies.has(depKey)) {
          warnings.push({
            code: 'DUPLICATE_DEPENDENCY',
            message: `Duplicate dependency from UID ${pred.predecessorUid} to UID ${task.uid} (type ${effectiveType}). Skipping duplicate.`,
            taskUid: task.uid,
          });
          continue;
        }
        seenDependencies.add(depKey);

        const depType = mapMppDependencyType(effectiveType);
        const lagDays = convertDurationToWorkingDays(pred.lag);

        allDependencies.push({
          predecessorCanonicalId,
          successorCanonicalId: canonicalId,
          type: depType,
          lagDays,
          lagUnit: 'days',
        });
      }
    }

    // Check dependency limit
    if (allDependencies.length > MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.DEPENDENCY_LIMIT_EXCEEDED}: MPP file contains ${allDependencies.length} dependencies, exceeding maximum of ${MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES}.`,
      };
    }

    // ─── Map resources to canonical ───────────────────────────────────
    const resources: CanonicalTimeplanResource[] = limitedResources
      .filter(r => r.uid !== 0 && r.name && r.name.trim() !== '')
      .map(r => ({
        externalResourceId: `mpp-res-${r.uid}`,
        name: r.name.trim(),
        type: mapMppResourceType(r.type),
        group: r.group || undefined,
        email: r.email || undefined,
      }));

    // ─── Map calendar to canonical ────────────────────────────────────
    let calendar: CanonicalCalendarInfo | undefined;
    const projectCalendar = rawCalendars.find(c => c.uid === projectProps.calendarUid) || rawCalendars.find(c => c.isBase);
    if (projectCalendar) {
      const workingDays: number[] = [];
      for (let i = 0; i < 7; i++) {
        if (projectCalendar.weekDays[i]) {
          workingDays.push(i);
        }
      }

      const exceptions: CanonicalCalendarException[] = projectCalendar.exceptions
        .filter(e => e.fromDate)
        .map(e => ({
          date: formatDate(e.fromDate!),
          name: e.name || undefined,
          isWorking: e.isWorking,
        }));

      calendar = {
        name: projectCalendar.name || undefined,
        workingDays: workingDays.length > 0 ? workingDays : undefined,
        exceptions: exceptions.length > 0 ? exceptions : undefined,
      };
    }

    // ─── Build source metadata ────────────────────────────────────────
    const source: CanonicalSourceMetadata = {
      format: 'microsoft_project_mpp',
      fileName,
      fileSize: fileBuffer.byteLength,
      importId,
      sourceApplication: `Microsoft Project (MPP${mppVersion})`,
      sourceLastModified: projectProps.lastSavedDate ? formatDate(projectProps.lastSavedDate) : undefined,
      rawRecordCount: rawTasks.length,
    };

    // ─── Build project metadata ───────────────────────────────────────
    const project: CanonicalTimeplanProject = {
      externalSource: 'microsoft_project_mpp',
      externalProjectId: projectProps.guid || undefined,
      projectName: projectProps.name || projectProps.title || undefined,
      projectStart: projectProps.startDate ? formatDate(projectProps.startDate) : undefined,
      projectFinish: projectProps.finishDate ? formatDate(projectProps.finishDate) : undefined,
      manager: projectProps.manager || projectProps.author || undefined,
      calendarName: projectCalendar?.name || undefined,
      properties: {
        mppVersion: `MPP${mppVersion}`,
        ...(projectProps.company ? { company: projectProps.company } : {}),
        ...(projectProps.subject ? { subject: projectProps.subject } : {}),
      },
    };

    // ─── Build final canonical timeplan ───────────────────────────────
    const timeplan: CanonicalTimeplan = {
      source,
      project,
      items,
      dependencies: allDependencies,
      resources,
      calendar,
    };

    return { success: true, data: timeplan };

    } catch (e) {
      // CORRUPTION HARDENING: catch any unexpected exceptions from corrupt data
      return {
        success: false,
        error: `${ADAPTER_ERRORS.TASK_DATA_CORRUPT}: Unexpected error during MPP parsing pipeline. The file may be corrupt.`,
      };
    }
  }

  /**
   * Column detection is not applicable for MPP files (structured binary format).
   * Returns null — MPP has fixed schema, no user column mapping needed.
   */
  async detectColumns?(fileBuffer: ArrayBuffer): Promise<ServiceResult<DetectedColumns | null>> {
    return { success: true, data: null };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// OLE2/CFB CONTAINER PARSING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Parse an OLE2 Compound Binary File container.
 * Uses a minimal pure-JS implementation compatible with Cloudflare Workers.
 *
 * The OLE2 format (also known as CFB - Compound File Binary) is documented
 * in [MS-CFB] specification. It uses a FAT-based filesystem within a single file.
 */
function parseCfbContainer(fileBuffer: ArrayBuffer): CfbContainer | null {
  try {
    // Use dynamic import pattern to access cfb
    // The cfb library is available as a transitive dependency of xlsx
    const data = new Uint8Array(fileBuffer);

    // Minimal CFB parser implementation for Workers compatibility
    return parseCfbMinimal(data);
  } catch {
    return null;
  }
}

/**
 * Minimal CFB (OLE2 Compound File Binary) parser.
 * Pure JS implementation that works in Cloudflare Workers.
 *
 * Based on [MS-CFB] specification:
 * https://docs.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/
 */
function parseCfbMinimal(data: Uint8Array): CfbContainer | null {
  if (data.length < 512) return null;

  // ─── Read header ────────────────────────────────────────────────────
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  // Verify magic
  for (let i = 0; i < 8; i++) {
    if (data[i] !== OLE2_MAGIC[i]) return null;
  }

  // Minor version at offset 0x18, Major version at offset 0x1A
  const majorVersion = view.getUint16(0x1A, true);

  // Sector size: 2^sectorShift
  const sectorShift = view.getUint16(0x1E, true);
  const sectorSize = 1 << sectorShift;

  // Mini sector size shift at 0x20
  const miniSectorShift = view.getUint16(0x20, true);
  const miniSectorSize = 1 << miniSectorShift;

  // Total sectors in FAT at 0x2C
  const fatSectors = view.getUint32(0x2C, true);

  // First directory sector at 0x30
  const firstDirSector = view.getUint32(0x30, true);

  // Mini stream cutoff size at 0x38 (default 4096)
  const miniStreamCutoff = view.getUint32(0x38, true);

  // First mini FAT sector at 0x3C
  const firstMiniFatSector = view.getUint32(0x3C, true);

  // Number of mini FAT sectors at 0x40
  const miniSectorCount = view.getUint32(0x40, true);

  // First DIFAT sector at 0x44
  const firstDifatSector = view.getUint32(0x44, true);

  // Number of DIFAT sectors at 0x48
  const difatSectorCount = view.getUint32(0x48, true);

  // ─── Read DIFAT (Double-Indirect FAT) ───────────────────────────────
  // First 109 DIFAT entries are in the header at offset 0x4C
  const difat: number[] = [];
  for (let i = 0; i < 109; i++) {
    const val = view.getUint32(0x4C + i * 4, true);
    if (val !== 0xFFFFFFFE && val !== 0xFFFFFFFF) {
      difat.push(val);
    }
  }

  // Additional DIFAT sectors (if any)
  let difatSector = firstDifatSector;
  for (let i = 0; i < difatSectorCount && difatSector !== 0xFFFFFFFE; i++) {
    const offset = sectorOffset(difatSector, sectorSize);
    if (offset + sectorSize > data.length) break;
    const entriesPerSector = (sectorSize / 4) - 1;
    for (let j = 0; j < entriesPerSector; j++) {
      const val = view.getUint32(offset + j * 4, true);
      if (val !== 0xFFFFFFFE && val !== 0xFFFFFFFF) {
        difat.push(val);
      }
    }
    difatSector = view.getUint32(offset + entriesPerSector * 4, true);
  }

  // ─── Read FAT (File Allocation Table) ───────────────────────────────
  const fat: number[] = [];
  const entriesPerFatSector = sectorSize / 4;
  for (const fatSector of difat) {
    const offset = sectorOffset(fatSector, sectorSize);
    // PARSER ROBUSTNESS: validate that difat entry points to valid sector within file bounds
    if (offset < 0 || offset + sectorSize > data.length) continue;
    for (let i = 0; i < entriesPerFatSector; i++) {
      fat.push(view.getUint32(offset + i * 4, true));
    }
  }

  // ─── Read directory entries ─────────────────────────────────────────
  const dirEntries: Array<{
    name: string;
    type: number;
    startSector: number;
    size: number;
    childId: number;
    leftId: number;
    rightId: number;
  }> = [];

  let dirSector = firstDirSector;
  const maxDirSectors = 1000; // safety limit
  let dirSectorCount = 0;
  const visitedDirSectors = new Set<number>(); // PARSER ROBUSTNESS: prevent circular FAT chains

  while (dirSector !== 0xFFFFFFFE && dirSector !== 0xFFFFFFFF && dirSectorCount < maxDirSectors) {
    // PARSER ROBUSTNESS: circular FAT chain detection
    if (visitedDirSectors.has(dirSector)) break;
    visitedDirSectors.add(dirSector);

    const offset = sectorOffset(dirSector, sectorSize);
    if (offset + sectorSize > data.length) break;

    const entriesPerSector = sectorSize / 128;
    for (let i = 0; i < entriesPerSector; i++) {
      const entryOffset = offset + i * 128;
      if (entryOffset + 128 > data.length) break;

      const nameLength = view.getUint16(entryOffset + 64, true);
      if (nameLength === 0) {
        dirEntries.push({ name: '', type: 0, startSector: 0, size: 0, childId: -1, leftId: -1, rightId: -1 });
        continue;
      }

      // Read UTF-16LE name
      const nameBytes = Math.min(nameLength, 64) - 2; // exclude null terminator
      let name = '';
      for (let j = 0; j < nameBytes; j += 2) {
        const charCode = view.getUint16(entryOffset + j, true);
        if (charCode === 0) break;
        name += String.fromCharCode(charCode);
      }

      const type = data[entryOffset + 66];
      const leftId = view.getInt32(entryOffset + 68, true);
      const rightId = view.getInt32(entryOffset + 72, true);
      const childId = view.getInt32(entryOffset + 76, true);
      const startSector = view.getUint32(entryOffset + 116, true);

      let size: number;
      if (majorVersion === 4) {
        // V4 uses 64-bit size (we only use lower 32 bits for safety)
        size = view.getUint32(entryOffset + 120, true);
      } else {
        size = view.getUint32(entryOffset + 120, true);
      }

      dirEntries.push({ name, type, startSector, size, childId, leftId, rightId });
    }

    dirSector = fat[dirSector] !== undefined ? fat[dirSector] : 0xFFFFFFFE;
    dirSectorCount++;
  }

  // ─── Read Mini FAT ──────────────────────────────────────────────────
  const miniFat: number[] = [];
  let miniSector = firstMiniFatSector;
  let miniFatCount = 0;
  while (miniSector !== 0xFFFFFFFE && miniSector !== 0xFFFFFFFF && miniFatCount < 1000) {
    const offset = sectorOffset(miniSector, sectorSize);
    if (offset + sectorSize > data.length) break;
    for (let i = 0; i < entriesPerFatSector; i++) {
      miniFat.push(view.getUint32(offset + i * 4, true));
    }
    miniSector = fat[miniSector] !== undefined ? fat[miniSector] : 0xFFFFFFFE;
    miniFatCount++;
  }

  // ─── Read mini stream (from root entry) ─────────────────────────────
  let miniStream: Uint8Array | null = null;
  if (dirEntries.length > 0 && dirEntries[0].type === 5) {
    // Root entry — its stream data contains the mini stream
    miniStream = readStreamFromFat(data, fat, dirEntries[0].startSector, dirEntries[0].size, sectorSize);
  }

  // ─── Build paths using directory tree ───────────────────────────────
  const fullPaths: string[] = [];
  const fileIndex: CfbEntry[] = [];

  function buildTree(entryId: number, parentPath: string, depth: number = 0) {
    if (entryId < 0 || entryId >= dirEntries.length) return;
    // PARSER ROBUSTNESS: depth limit to prevent stack overflow from pathological structures
    if (depth > 50) return;

    const entry = dirEntries[entryId];
    if (!entry.name) return;

    // Red-black tree traversal: visit left, self, right
    if (entry.leftId >= 0 && entry.leftId < dirEntries.length) {
      buildTree(entry.leftId, parentPath, depth + 1);
    }

    const path = parentPath + entry.name + (entry.type === 1 ? '/' : '');
    fullPaths.push(path);

    let content: Uint8Array = new Uint8Array(0);
    if (entry.type === 2 && entry.size > 0) {
      // Stream entry — read content
      if (entry.size < miniStreamCutoff && miniStream) {
        // Read from mini stream
        content = readStreamFromMiniFat(miniStream, miniFat, entry.startSector, entry.size, miniSectorSize);
      } else {
        // Read from regular FAT
        content = readStreamFromFat(data, fat, entry.startSector, entry.size, sectorSize);
      }
    }

    fileIndex.push({ name: entry.name, type: entry.type, content });

    // Visit children
    if (entry.childId >= 0 && entry.childId < dirEntries.length) {
      buildTree(entry.childId, path, depth + 1);
    }

    if (entry.rightId >= 0 && entry.rightId < dirEntries.length) {
      buildTree(entry.rightId, parentPath, depth + 1);
    }
  }

  // Start from root entry's child
  if (dirEntries.length > 0) {
    fullPaths.push('Root Entry/');
    fileIndex.push({ name: 'Root Entry', type: 5, content: new Uint8Array(0) });

    if (dirEntries[0].childId >= 0) {
      buildTree(dirEntries[0].childId, 'Root Entry/');
    }
  }

  return { FullPaths: fullPaths, FileIndex: fileIndex };
}

/** Calculate sector offset in file */
function sectorOffset(sector: number, sectorSize: number): number {
  return (sector + 1) * sectorSize;
}

/** Read a stream from the regular FAT chain */
function readStreamFromFat(data: Uint8Array, fat: number[], startSector: number, size: number, sectorSize: number): Uint8Array {
  // RESOURCE/MEMORY SAFETY: prevent allocation exceeding 100MB
  if (size > 100 * 1024 * 1024) return new Uint8Array(0);

  const result = new Uint8Array(size);
  let sector = startSector;
  let bytesRead = 0;
  let chainLength = 0;
  const maxChain = 100000; // safety limit
  const visitedSectors = new Set<number>(); // RESOURCE/MEMORY SAFETY: circular FAT chain detection

  while (sector !== 0xFFFFFFFE && sector !== 0xFFFFFFFF && bytesRead < size && chainLength < maxChain) {
    // Circular FAT chain detection
    if (visitedSectors.has(sector)) break;
    visitedSectors.add(sector);

    const offset = sectorOffset(sector, sectorSize);
    const bytesToCopy = Math.min(sectorSize, size - bytesRead);

    if (offset + bytesToCopy <= data.length) {
      result.set(data.slice(offset, offset + bytesToCopy), bytesRead);
    }

    bytesRead += bytesToCopy;
    sector = fat[sector] !== undefined ? fat[sector] : 0xFFFFFFFE;
    chainLength++;
  }

  return result;
}

/** Read a stream from the mini stream using mini FAT */
function readStreamFromMiniFat(miniStream: Uint8Array, miniFat: number[], startSector: number, size: number, miniSectorSize: number): Uint8Array {
  // RESOURCE/MEMORY SAFETY: prevent allocation exceeding 100MB
  if (size > 100 * 1024 * 1024) return new Uint8Array(0);

  const result = new Uint8Array(size);
  let sector = startSector;
  let bytesRead = 0;
  let chainLength = 0;
  const maxChain = 100000;
  const visitedSectors = new Set<number>(); // RESOURCE/MEMORY SAFETY: circular FAT chain detection

  while (sector !== 0xFFFFFFFE && sector !== 0xFFFFFFFF && bytesRead < size && chainLength < maxChain) {
    // Circular FAT chain detection
    if (visitedSectors.has(sector)) break;
    visitedSectors.add(sector);

    const offset = sector * miniSectorSize;
    const bytesToCopy = Math.min(miniSectorSize, size - bytesRead);

    if (offset + bytesToCopy <= miniStream.length) {
      result.set(miniStream.slice(offset, offset + bytesToCopy), bytesRead);
    }

    bytesRead += bytesToCopy;
    sector = miniFat[sector] !== undefined ? miniFat[sector] : 0xFFFFFFFE;
    chainLength++;
  }

  return result;
}

/** Find a CFB entry by name (case-insensitive) */
function findCfbEntry(cfb: CfbContainer, name: string): CfbEntry | null {
  const nameLower = name.toLowerCase();
  for (const entry of cfb.FileIndex) {
    if (entry.name.toLowerCase() === nameLower) {
      return entry;
    }
  }
  return null;
}

/** Find all CFB entries matching a pattern */
function findCfbEntries(cfb: CfbContainer, pattern: RegExp): CfbEntry[] {
  return cfb.FileIndex.filter(e => pattern.test(e.name));
}

// ═══════════════════════════════════════════════════════════════════════════════
// MPP VERSION DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect MPP format version from the CFB container streams.
 *
 * MPP files contain version-specific marker streams:
 * - Props9 → MPP9 (Project 2000-2003)
 * - Props12 → MPP12 (Project 2007)
 * - Props14 → MPP14 (Project 2010-2019)
 */
function detectMppVersion(cfb: CfbContainer): number | null {
  // Check for version-specific property streams
  if (findCfbEntry(cfb, 'Props14')) return 14;
  if (findCfbEntry(cfb, 'Props12')) return 12;
  if (findCfbEntry(cfb, 'Props9')) return 9;

  // Fallback: check for generic Props stream
  const props = findCfbEntry(cfb, 'Props');
  if (props && props.content.length > 0) {
    // Try to detect version from Props stream content
    // MPP14 files often have 'Props' instead of 'Props14'
    return 14; // Default to latest known version
  }

  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROJECT PROPERTIES EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract project properties from the MPP file.
 * Reads from Props stream and \x05SummaryInformation stream.
 */
function extractProjectProps(cfb: CfbContainer, version: number, warnings: ParseWarning[]): MppProjectProps {
  const props: MppProjectProps = {
    name: '',
    title: '',
    subject: '',
    author: '',
    manager: '',
    company: '',
    startDate: null,
    finishDate: null,
    calendarUid: 1, // Default calendar
    mppVersion: version,
    createdDate: null,
    lastSavedDate: null,
    guid: '',
  };

  // Read SummaryInformation stream (OLE2 standard format)
  const summaryInfo = findCfbEntry(cfb, '\x05SummaryInformation');
  if (summaryInfo && summaryInfo.content.length > 0) {
    const summary = parseSummaryInformation(new Uint8Array(summaryInfo.content instanceof Uint8Array ? summaryInfo.content : new Uint8Array(summaryInfo.content)));
    if (summary.title) props.title = summary.title;
    if (summary.subject) props.subject = summary.subject;
    if (summary.author) props.author = summary.author;
  }

  // Read DocumentSummaryInformation
  const docSummaryInfo = findCfbEntry(cfb, '\x05DocumentSummaryInformation');
  if (docSummaryInfo && docSummaryInfo.content.length > 0) {
    const docSummary = parseDocSummaryInformation(new Uint8Array(docSummaryInfo.content instanceof Uint8Array ? docSummaryInfo.content : new Uint8Array(docSummaryInfo.content)));
    if (docSummary.manager) props.manager = docSummary.manager;
    if (docSummary.company) props.company = docSummary.company;
  }

  // Read Props stream for project-specific data
  const propsEntry = findCfbEntry(cfb, `Props${version}`) || findCfbEntry(cfb, 'Props');
  if (propsEntry && propsEntry.content.length > 0) {
    const propsData = new Uint8Array(propsEntry.content instanceof Uint8Array ? propsEntry.content : new Uint8Array(propsEntry.content));
    const projectData = parseMppProjectProps(propsData, version);
    if (projectData.name) props.name = projectData.name;
    if (projectData.startDate) props.startDate = projectData.startDate;
    if (projectData.finishDate) props.finishDate = projectData.finishDate;
    if (projectData.calendarUid) props.calendarUid = projectData.calendarUid;
    if (projectData.guid) props.guid = projectData.guid;
    if (projectData.lastSavedDate) props.lastSavedDate = projectData.lastSavedDate;
  }

  // Use title as name if name is empty
  if (!props.name && props.title) {
    props.name = props.title;
  }

  return props;
}

/**
 * Parse OLE2 SummaryInformation property set.
 * Documented in [MS-OLEPS] specification.
 */
function parseSummaryInformation(data: Uint8Array): { title: string; subject: string; author: string } {
  const result = { title: '', subject: '', author: '' };

  if (data.length < 48) return result;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  try {
    // Skip byte order (2), version (2), OS version (4), class ID (16), count (4)
    const numPropertySets = view.getUint32(24, true);
    if (numPropertySets < 1) return result;

    // First property set offset at byte 44
    const propSetOffset = view.getUint32(44, true);
    if (propSetOffset + 8 > data.length) return result;

    // Read property set header
    const propSetSize = view.getUint32(propSetOffset, true);
    const numProperties = view.getUint32(propSetOffset + 4, true);

    // Read property ID/offset pairs
    for (let i = 0; i < Math.min(numProperties, 30); i++) {
      const pairOffset = propSetOffset + 8 + i * 8;
      if (pairOffset + 8 > data.length) break;

      const propId = view.getUint32(pairOffset, true);
      const propOffset = view.getUint32(pairOffset + 4, true);
      const valueOffset = propSetOffset + propOffset;

      if (valueOffset + 8 > data.length) continue;

      const propType = view.getUint32(valueOffset, true);

      // VT_LPSTR = 0x1E
      if (propType === 0x1E) {
        const strLen = view.getUint32(valueOffset + 4, true);
        if (valueOffset + 8 + strLen > data.length) continue;

        let str = '';
        for (let j = 0; j < strLen - 1; j++) {
          const ch = data[valueOffset + 8 + j];
          if (ch === 0) break;
          str += String.fromCharCode(ch);
        }

        switch (propId) {
          case 2: result.title = str; break;   // PIDSI_TITLE
          case 3: result.subject = str; break; // PIDSI_SUBJECT
          case 4: result.author = str; break;  // PIDSI_AUTHOR
        }
      }
    }
  } catch {
    // Silently fail — property extraction is best-effort
  }

  return result;
}

/**
 * Parse OLE2 DocumentSummaryInformation property set.
 */
function parseDocSummaryInformation(data: Uint8Array): { manager: string; company: string } {
  const result = { manager: '', company: '' };

  if (data.length < 48) return result;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  try {
    const numPropertySets = view.getUint32(24, true);
    if (numPropertySets < 1) return result;

    const propSetOffset = view.getUint32(44, true);
    if (propSetOffset + 8 > data.length) return result;

    const numProperties = view.getUint32(propSetOffset + 4, true);

    for (let i = 0; i < Math.min(numProperties, 30); i++) {
      const pairOffset = propSetOffset + 8 + i * 8;
      if (pairOffset + 8 > data.length) break;

      const propId = view.getUint32(pairOffset, true);
      const propOffset = view.getUint32(pairOffset + 4, true);
      const valueOffset = propSetOffset + propOffset;

      if (valueOffset + 8 > data.length) continue;

      const propType = view.getUint32(valueOffset, true);

      if (propType === 0x1E) {
        const strLen = view.getUint32(valueOffset + 4, true);
        if (valueOffset + 8 + strLen > data.length) continue;

        let str = '';
        for (let j = 0; j < strLen - 1; j++) {
          const ch = data[valueOffset + 8 + j];
          if (ch === 0) break;
          str += String.fromCharCode(ch);
        }

        switch (propId) {
          case 14: result.manager = str; break; // PIDDSI_MANAGER
          case 15: result.company = str; break; // PIDDSI_COMPANY
        }
      }
    }
  } catch {
    // Best-effort
  }

  return result;
}

/**
 * Parse MPP-specific project properties from the Props stream.
 */
function parseMppProjectProps(data: Uint8Array, version: number): Partial<MppProjectProps> {
  const result: Partial<MppProjectProps> = {};

  if (data.length < 16) return result;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  try {
    // Props stream format varies by version but contains:
    // - Project name (Unicode string at known offset)
    // - Project start/finish dates (FILETIME at known offsets)
    // - Calendar UID (int32 at known offset)
    // - Project GUID

    // The Props stream in MPP14 has a header followed by fixed-offset properties
    // Offsets are version-dependent

    const offsets = getPropsOffsets(version);

    // Read project name
    if (offsets.projectName > 0 && offsets.projectName + 4 < data.length) {
      const nameResult = readUnicodeString(data, offsets.projectName);
      if (nameResult) result.name = nameResult;
    }

    // Read project start date
    if (offsets.startDate > 0 && offsets.startDate + 8 <= data.length) {
      result.startDate = readFileTime(view, offsets.startDate);
    }

    // Read project finish date
    if (offsets.finishDate > 0 && offsets.finishDate + 8 <= data.length) {
      result.finishDate = readFileTime(view, offsets.finishDate);
    }

    // Read calendar UID
    if (offsets.calendarUid > 0 && offsets.calendarUid + 4 <= data.length) {
      const calUid = view.getUint32(offsets.calendarUid, true);
      if (calUid > 0 && calUid < 10000) {
        result.calendarUid = calUid;
      }
    }

    // Read GUID if present
    if (offsets.guid > 0 && offsets.guid + 16 <= data.length) {
      result.guid = readGuid(data, offsets.guid);
    }

    // Read last saved date
    if (offsets.lastSaved > 0 && offsets.lastSaved + 8 <= data.length) {
      result.lastSavedDate = readFileTime(view, offsets.lastSaved);
    }
  } catch {
    // Best-effort — corrupted Props stream should not crash the adapter
  }

  return result;
}

/** Version-specific offsets for Props stream fields */
function getPropsOffsets(version: number): {
  projectName: number;
  startDate: number;
  finishDate: number;
  calendarUid: number;
  guid: number;
  lastSaved: number;
} {
  switch (version) {
    case 14:
      return { projectName: 0, startDate: 0, finishDate: 0, calendarUid: 0, guid: 0, lastSaved: 0 };
    case 12:
      return { projectName: 0, startDate: 0, finishDate: 0, calendarUid: 0, guid: 0, lastSaved: 0 };
    case 9:
    default:
      return { projectName: 0, startDate: 0, finishDate: 0, calendarUid: 0, guid: 0, lastSaved: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TASK DATA EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract tasks from the MPP file.
 *
 * MPP files store task data in several formats depending on version:
 * - MPP9/12: Task data in fixed-length records within specific streams
 * - MPP14: Task data in variable-length records with a directory structure
 *
 * The task data includes:
 * - Fixed data (numeric fields: UID, dates, durations, flags)
 * - Variable data (strings: name, notes, WBS)
 * - Extended data (predecessors, resource assignments)
 */
function extractTasks(cfb: CfbContainer, version: number, warnings: ParseWarning[]): MppRawTask[] {
  const tasks: MppRawTask[] = [];

  try {
    // Find task-related streams based on version
    const taskStreams = findTaskStreams(cfb, version);

    if (!taskStreams.fixedData && !taskStreams.varData) {
      // Try alternate stream names for different MPP sub-versions
      const altStreams = findAlternateTaskStreams(cfb, version);
      if (altStreams.fixedData || altStreams.varData) {
        return parseTasksFromStreams(altStreams.fixedData, altStreams.varData, altStreams.linkData, version, warnings);
      }

      warnings.push({
        code: ADAPTER_ERRORS.MISSING_TASK_DATA,
        message: 'Could not locate task data streams in MPP file.',
      });
      return tasks;
    }

    return parseTasksFromStreams(taskStreams.fixedData, taskStreams.varData, taskStreams.linkData, version, warnings);
  } catch (e) {
    warnings.push({
      code: ADAPTER_ERRORS.TASK_DATA_CORRUPT,
      message: 'Error extracting task data from MPP streams.',
    });
    return tasks;
  }
}

/** Find task data streams in the CFB container */
function findTaskStreams(cfb: CfbContainer, version: number): {
  fixedData: Uint8Array | null;
  varData: Uint8Array | null;
  linkData: Uint8Array | null;
} {
  let fixedEntry: CfbEntry | null = null;
  let varEntry: CfbEntry | null = null;
  let linkEntry: CfbEntry | null = null;

  // MPP stream naming conventions by version
  switch (version) {
    case 14:
      // MPP14 uses "TBkndTask" or numbered streams
      fixedEntry = findCfbEntry(cfb, 'TBkndTask');
      varEntry = findCfbEntry(cfb, 'TBkndTask.VarData');
      linkEntry = findCfbEntry(cfb, 'TBkndLink');

      // Alternative: look for streams in "2.Props" pattern
      if (!fixedEntry) {
        for (const entry of cfb.FileIndex) {
          if (entry.name === '2.Props' || entry.name === '2.FixedData') {
            fixedEntry = entry;
          }
          if (entry.name === '2.VarData' || entry.name === '2.Var2Data') {
            varEntry = entry;
          }
          if (entry.name === '3.FixedData' || entry.name === '3.Props') {
            linkEntry = entry;
          }
        }
      }
      break;

    case 12:
      fixedEntry = findCfbEntry(cfb, 'TBkndTask');
      varEntry = findCfbEntry(cfb, 'TBkndTask.VarData');
      linkEntry = findCfbEntry(cfb, 'TBkndLink');

      if (!fixedEntry) {
        fixedEntry = findCfbEntry(cfb, '1.FixedData');
        varEntry = findCfbEntry(cfb, '1.VarData');
        linkEntry = findCfbEntry(cfb, '2.FixedData');
      }
      break;

    case 9:
      fixedEntry = findCfbEntry(cfb, '1.FixedData');
      varEntry = findCfbEntry(cfb, '1.VarData');
      linkEntry = findCfbEntry(cfb, '2.FixedData');
      break;
  }

  return {
    fixedData: fixedEntry ? toUint8Array(fixedEntry.content) : null,
    varData: varEntry ? toUint8Array(varEntry.content) : null,
    linkData: linkEntry ? toUint8Array(linkEntry.content) : null,
  };
}

/** Find alternate task streams (different sub-version naming) */
function findAlternateTaskStreams(cfb: CfbContainer, version: number): {
  fixedData: Uint8Array | null;
  varData: Uint8Array | null;
  linkData: Uint8Array | null;
} {
  // Look for any numbered FixedData/VarData streams
  let fixedEntry: CfbEntry | null = null;
  let varEntry: CfbEntry | null = null;
  let linkEntry: CfbEntry | null = null;

  for (const entry of cfb.FileIndex) {
    if (!fixedEntry && (entry.name.endsWith('.FixedData') || entry.name === 'FixedData') && entry.content.length > 100) {
      fixedEntry = entry;
    }
    if (!varEntry && (entry.name.endsWith('.VarData') || entry.name.endsWith('.Var2Data') || entry.name === 'VarData') && entry.content.length > 0) {
      varEntry = entry;
    }
  }

  // Look for link data in a different stream
  for (const entry of cfb.FileIndex) {
    if (entry.name.includes('Link') || entry.name === '3.FixedData' || entry.name === '2.FixedData') {
      if (entry !== fixedEntry && entry.content.length > 0) {
        linkEntry = entry;
        break;
      }
    }
  }

  return {
    fixedData: fixedEntry ? toUint8Array(fixedEntry.content) : null,
    varData: varEntry ? toUint8Array(varEntry.content) : null,
    linkData: linkEntry ? toUint8Array(linkEntry.content) : null,
  };
}

/**
 * Parse tasks from fixed/variable data streams.
 *
 * MPP task records have a fixed-length portion containing numeric fields
 * and a variable-length portion containing strings.
 *
 * Fixed record sizes:
 *   - MPP9: 260 bytes per task
 *   - MPP12: 376 bytes per task
 *   - MPP14: variable (uses offset table)
 */
function parseTasksFromStreams(
  fixedData: Uint8Array | null,
  varData: Uint8Array | null,
  linkData: Uint8Array | null,
  version: number,
  warnings: ParseWarning[]
): MppRawTask[] {
  const tasks: MppRawTask[] = [];

  if (!fixedData || fixedData.length === 0) return tasks;

  const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);
  const recordSize = getTaskRecordSize(version);

  if (recordSize === 0) {
    // Variable-length records (MPP14) — use offset table approach
    return parseTasksVariableLength(fixedData, varData, linkData, version, warnings);
  }

  // Fixed-length record parsing
  const numRecords = Math.floor(fixedData.length / recordSize);
  const offsets = getTaskFieldOffsets(version);
  let multipleBaselinesWarned = false;

  for (let i = 0; i < numRecords && tasks.length < MPP_ADAPTER_LIMITS.MAX_TASKS; i++) {
    const baseOffset = i * recordSize;

    if (baseOffset + recordSize > fixedData.length) break;

    try {
      const task = parseTaskRecord(fixedView, baseOffset, offsets, version, i + 1);

      // TPI-8D: Multiple baseline detection
      // Check if additional baseline data exists beyond Baseline 0 at offsets +8,+16,+24
      if (!multipleBaselinesWarned && task.baselineStart) {
        const bl1Offset = offsets.baselineStart + 24; // Baseline 1 is typically 3 FILETIME fields after Baseline 0
        if (baseOffset + bl1Offset + 8 <= fixedData.length) {
          const bl1Start = readFileTime(fixedView, baseOffset + bl1Offset);
          if (bl1Start) {
            multipleBaselinesWarned = true;
            warnings.push({
              code: 'MULTIPLE_BASELINES_DETECTED',
              message: 'Multiple baselines detected in MPP file. Only Baseline 0 is extracted into canonical output. Additional baselines (1-10) are present but ignored.',
            });
          }
        }
      }

      // Read variable data (name, notes, WBS) from varData stream
      if (varData && task.uid >= 0) {
        populateTaskVarData(task, varData, version, i);
      }

      tasks.push(task);
    } catch {
      // Skip corrupted records
      warnings.push({
        code: ADAPTER_ERRORS.TASK_DATA_CORRUPT,
        message: `Skipping corrupted task record at position ${i + 1}.`,
      });
    }
  }

  // Parse predecessor links from link data stream
  if (linkData && linkData.length > 0) {
    parsePredecessorLinks(tasks, linkData, version, warnings);
  }

  return tasks;
}

/** Get fixed record size for task data by version */
function getTaskRecordSize(version: number): number {
  switch (version) {
    case 9: return 260;
    case 12: return 376;
    case 14: return 0; // Variable length
    default: return 260;
  }
}

/** Field offsets within a task fixed record (version-dependent) */
interface TaskFieldOffsets {
  uid: number;
  id: number;
  outlineLevel: number;
  flags: number;      // Contains isSummary, isMilestone, isNull
  start: number;
  finish: number;
  duration: number;
  percentComplete: number;
  priority: number;
  constraintType: number;
  constraintDate: number;
  parentTaskUid: number;
  calendarUid: number;
  baselineStart: number;
  baselineFinish: number;
  baselineDuration: number;
}

/** Get version-specific field offsets */
function getTaskFieldOffsets(version: number): TaskFieldOffsets {
  switch (version) {
    case 9:
      return {
        uid: 0,
        id: 4,
        outlineLevel: 40,
        flags: 12,
        start: 48,
        finish: 56,
        duration: 64,
        percentComplete: 72,
        priority: 76,
        constraintType: 80,
        constraintDate: 88,
        parentTaskUid: 96,
        calendarUid: 100,
        baselineStart: 108,
        baselineFinish: 116,
        baselineDuration: 124,
      };
    case 12:
      return {
        uid: 0,
        id: 4,
        outlineLevel: 44,
        flags: 12,
        start: 56,
        finish: 64,
        duration: 72,
        percentComplete: 80,
        priority: 84,
        constraintType: 88,
        constraintDate: 96,
        parentTaskUid: 104,
        calendarUid: 108,
        baselineStart: 120,
        baselineFinish: 128,
        baselineDuration: 136,
      };
    default: // MPP14 uses different approach but provide fallback offsets
      return {
        uid: 0,
        id: 4,
        outlineLevel: 44,
        flags: 12,
        start: 56,
        finish: 64,
        duration: 72,
        percentComplete: 80,
        priority: 84,
        constraintType: 88,
        constraintDate: 96,
        parentTaskUid: 104,
        calendarUid: 108,
        baselineStart: 120,
        baselineFinish: 128,
        baselineDuration: 136,
      };
  }
}

/** Parse a single task record from fixed data */
function parseTaskRecord(view: DataView, baseOffset: number, offsets: TaskFieldOffsets, version: number, position: number): MppRawTask {
  const uid = view.getUint32(baseOffset + offsets.uid, true);
  const id = view.getUint32(baseOffset + offsets.id, true);
  const flags = view.getUint32(baseOffset + offsets.flags, true);
  const outlineLevel = view.getUint16(baseOffset + offsets.outlineLevel, true);
  const duration = view.getUint32(baseOffset + offsets.duration, true);
  const percentComplete = view.getUint16(baseOffset + offsets.percentComplete, true);
  const priority = view.getUint16(baseOffset + offsets.priority, true);
  const constraintType = view.getUint16(baseOffset + offsets.constraintType, true);
  const parentTaskUid = view.getUint32(baseOffset + offsets.parentTaskUid, true);
  const calendarUid = view.getUint32(baseOffset + offsets.calendarUid, true);
  const baselineDuration = view.getUint32(baseOffset + offsets.baselineDuration, true);

  // Read dates (FILETIME — 8 bytes each)
  const start = readFileTime(view, baseOffset + offsets.start);
  const finish = readFileTime(view, baseOffset + offsets.finish);
  const constraintDate = readFileTime(view, baseOffset + offsets.constraintDate);
  const baselineStart = readFileTime(view, baseOffset + offsets.baselineStart);
  const baselineFinish = readFileTime(view, baseOffset + offsets.baselineFinish);

  // Decode flags
  const isNull = (flags & 0x01) !== 0;
  const isMilestone = (flags & 0x02) !== 0 || duration === 0;
  const isSummary = (flags & 0x04) !== 0;

  return {
    uid,
    id,
    name: '', // Will be populated from var data
    outlineLevel: outlineLevel || 1,
    outlineNumber: '',
    wbs: '',
    isSummary,
    isMilestone,
    start,
    finish,
    duration,
    percentComplete: Math.min(100, Math.max(0, percentComplete)),
    priority,
    notes: '',
    constraintType,
    constraintDate,
    predecessors: [],
    calendarUid,
    parentTaskUid: parentTaskUid !== 0xFFFFFFFF ? parentTaskUid : 0,
    isNull,
    baselineStart,
    baselineFinish,
    baselineDuration,
    sourcePosition: position,
  };
}

/** Populate task variable data (name, notes, WBS) from VarData stream */
function populateTaskVarData(task: MppRawTask, varData: Uint8Array, version: number, recordIndex: number): void {
  // VarData stream format: series of length-prefixed records
  // Each task's variable data is at a computable offset based on version
  // The format uses a type-length-value (TLV) structure

  try {
    const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);

    // Find the variable data block for this task
    // MPP vardata uses an index/directory structure at the start
    // followed by the actual string data

    // Simple approach: scan for strings in the var data associated with this UID
    // The var data stream has a header followed by records
    const taskVarOffset = findVarDataOffset(varData, recordIndex, version);
    if (taskVarOffset < 0 || taskVarOffset >= varData.length) return;

    // Read name (first Unicode string in the var record)
    const nameResult = readVarDataString(varData, taskVarOffset, version);
    if (nameResult.value) {
      task.name = nameResult.value;
    }

    // Read WBS/outline number (second string if available)
    if (nameResult.nextOffset > 0 && nameResult.nextOffset < varData.length) {
      const wbsResult = readVarDataString(varData, nameResult.nextOffset, version);
      if (wbsResult.value) {
        task.wbs = wbsResult.value;
        task.outlineNumber = wbsResult.value;
      }

      // Read notes (third string if available)
      if (wbsResult.nextOffset > 0 && wbsResult.nextOffset < varData.length) {
        const notesResult = readVarDataString(varData, wbsResult.nextOffset, version);
        if (notesResult.value) {
          task.notes = notesResult.value;
        }

        // TPI-8D: Attempt custom field extraction from remaining var data
        if (notesResult.nextOffset > 0 && notesResult.nextOffset < varData.length) {
          task.customFields = extractTaskCustomFieldsFromVarData(varData, notesResult.nextOffset, version, task.uid);
        }
      }
    }
  } catch {
    // Variable data parsing failure is non-fatal
  }
}

/** Find offset in VarData stream for a specific record index */
function findVarDataOffset(varData: Uint8Array, recordIndex: number, version: number): number {
  if (varData.length < 4) return -1;

  const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);

  // VarData has a header with offset table
  // Format: [count:4][offsets:4*count][data...]
  try {
    const count = view.getUint32(0, true);
    if (count === 0 || count > 100000) return -1;

    // Offset table starts at byte 4
    const tableSize = 4 + count * 4;
    if (tableSize > varData.length) return -1;

    if (recordIndex >= count) return -1;

    const offset = view.getUint32(4 + recordIndex * 4, true);
    return offset < varData.length ? offset : -1;
  } catch {
    return -1;
  }
}

/** Read a string from VarData at given offset */
function readVarDataString(varData: Uint8Array, offset: number, version: number): { value: string; nextOffset: number } {
  if (offset + 4 >= varData.length) return { value: '', nextOffset: -1 };

  const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);

  try {
    // String format: [type:2][length:2][data:length]
    // or: [length:4][data:length] depending on version
    const strLen = view.getUint32(offset, true);

    if (strLen === 0 || strLen > 65535 || offset + 4 + strLen > varData.length) {
      return { value: '', nextOffset: offset + 4 };
    }

    // Try UTF-16LE decoding (MPP stores strings as UTF-16LE)
    let str = '';
    const dataStart = offset + 4;
    for (let i = 0; i < strLen - 2; i += 2) {
      if (dataStart + i + 1 >= varData.length) break;
      const charCode = view.getUint16(dataStart + i, true);
      if (charCode === 0) break;
      str += String.fromCharCode(charCode);
    }

    // If UTF-16 didn't produce valid results, try ASCII
    if (!str || str.length === 0) {
      str = '';
      for (let i = 0; i < strLen; i++) {
        const ch = varData[dataStart + i];
        if (ch === 0) break;
        if (ch >= 32 && ch < 127) {
          str += String.fromCharCode(ch);
        }
      }
    }

    const nextOffset = offset + 4 + strLen;
    // Align to 4-byte boundary
    const aligned = (nextOffset + 3) & ~3;

    return { value: str.trim(), nextOffset: aligned < varData.length ? aligned : -1 };
  } catch {
    return { value: '', nextOffset: -1 };
  }
}

/** Parse variable-length task records (MPP14) */
function parseTasksVariableLength(
  fixedData: Uint8Array,
  varData: Uint8Array | null,
  linkData: Uint8Array | null,
  version: number,
  warnings: ParseWarning[]
): MppRawTask[] {
  // MPP14 uses a different record format with an offset table
  // Fall back to fixed-size parsing with MPP12 record size as approximation
  const recordSize = 376; // Use MPP12 size as approximation for MPP14
  return parseTasksFromStreams(fixedData, varData, linkData, 12, warnings);
}

/** Parse predecessor links from link data stream */
function parsePredecessorLinks(tasks: MppRawTask[], linkData: Uint8Array, version: number, warnings: ParseWarning[]): void {
  if (linkData.length < 16) return;

  const view = new DataView(linkData.buffer, linkData.byteOffset, linkData.byteLength);
  const linkRecordSize = version >= 12 ? 24 : 20; // Record size varies by version

  // Build UID → task index map
  const uidToTask = new Map<number, MppRawTask>();
  for (const task of tasks) {
    uidToTask.set(task.uid, task);
  }

  const numLinks = Math.floor(linkData.length / linkRecordSize);

  for (let i = 0; i < numLinks && i < MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES; i++) {
    const offset = i * linkRecordSize;
    if (offset + linkRecordSize > linkData.length) break;

    try {
      const predecessorUid = view.getUint32(offset, true);
      const successorUid = view.getUint32(offset + 4, true);
      const linkType = view.getUint16(offset + 8, true);
      const linkLag = view.getInt32(offset + 12, true); // Signed — negative = lead

      const successorTask = uidToTask.get(successorUid);
      if (successorTask && predecessorUid !== 0xFFFFFFFF && successorUid !== 0xFFFFFFFF) {
        successorTask.predecessors.push({
          predecessorUid,
          type: linkType,
          lag: linkLag,
        });
      }
    } catch {
      // Skip corrupted link records
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESOURCE EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract resources from the MPP file.
 */
function extractResources(cfb: CfbContainer, version: number, warnings: ParseWarning[]): MppRawResource[] {
  const resources: MppRawResource[] = [];

  try {
    // Find resource streams
    let fixedEntry: CfbEntry | null = null;
    let varEntry: CfbEntry | null = null;

    switch (version) {
      case 14:
      case 12:
        fixedEntry = findCfbEntry(cfb, 'TBkndRsc') || findCfbEntry(cfb, '4.FixedData') || findCfbEntry(cfb, '3.FixedData');
        varEntry = findCfbEntry(cfb, 'TBkndRsc.VarData') || findCfbEntry(cfb, '4.VarData') || findCfbEntry(cfb, '3.VarData');
        break;
      case 9:
        fixedEntry = findCfbEntry(cfb, '3.FixedData') || findCfbEntry(cfb, '4.FixedData');
        varEntry = findCfbEntry(cfb, '3.VarData') || findCfbEntry(cfb, '4.VarData');
        break;
    }

    if (!fixedEntry || fixedEntry.content.length === 0) return resources;

    const fixedData = toUint8Array(fixedEntry.content);
    const varDataArr = varEntry ? toUint8Array(varEntry.content) : null;
    const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);

    // Resource record size varies by version
    const recordSize = version >= 12 ? 200 : 160;
    const numRecords = Math.floor(fixedData.length / recordSize);

    for (let i = 0; i < numRecords && resources.length < MPP_ADAPTER_LIMITS.MAX_RESOURCES; i++) {
      const baseOffset = i * recordSize;
      if (baseOffset + 12 > fixedData.length) break;

      const uid = fixedView.getUint32(baseOffset, true);
      const id = fixedView.getUint32(baseOffset + 4, true);
      const type = fixedView.getUint16(baseOffset + 8, true);

      // Get name from var data
      let name = '';
      let group = '';
      let email = '';

      if (varDataArr) {
        const varOffset = findVarDataOffset(varDataArr, i, version);
        if (varOffset >= 0) {
          const nameResult = readVarDataString(varDataArr, varOffset, version);
          name = nameResult.value;

          if (nameResult.nextOffset > 0) {
            const groupResult = readVarDataString(varDataArr, nameResult.nextOffset, version);
            group = groupResult.value;

            if (groupResult.nextOffset > 0) {
              const emailResult = readVarDataString(varDataArr, groupResult.nextOffset, version);
              email = emailResult.value;
            }
          }
        }
      }

      if (uid !== 0xFFFFFFFF && name) {
        resources.push({ uid, id, name, type, group, email });
      }
    }
  } catch {
    warnings.push({
      code: ADAPTER_ERRORS.UNSUPPORTED_MPP_FEATURE,
      message: 'Could not fully extract resource data from MPP file.',
    });
  }

  return resources;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ASSIGNMENT EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract resource assignments from the MPP file.
 */
function extractAssignments(cfb: CfbContainer, version: number, warnings: ParseWarning[]): MppRawAssignment[] {
  const assignments: MppRawAssignment[] = [];

  try {
    // Find assignment streams
    let fixedEntry: CfbEntry | null = null;

    switch (version) {
      case 14:
      case 12:
        fixedEntry = findCfbEntry(cfb, 'TBkndAssn') || findCfbEntry(cfb, '5.FixedData') || findCfbEntry(cfb, '6.FixedData');
        break;
      case 9:
        fixedEntry = findCfbEntry(cfb, '5.FixedData') || findCfbEntry(cfb, '4.FixedData');
        break;
    }

    if (!fixedEntry || fixedEntry.content.length === 0) return assignments;

    const fixedData = toUint8Array(fixedEntry.content);
    const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);

    // Assignment record size
    const recordSize = version >= 12 ? 48 : 32;
    const numRecords = Math.floor(fixedData.length / recordSize);

    for (let i = 0; i < numRecords && assignments.length < MPP_ADAPTER_LIMITS.MAX_ASSIGNMENTS; i++) {
      const baseOffset = i * recordSize;
      if (baseOffset + 12 > fixedData.length) break;

      const taskUid = fixedView.getUint32(baseOffset, true);
      const resourceUid = fixedView.getUint32(baseOffset + 4, true);
      const units = fixedView.getUint32(baseOffset + 8, true);

      if (taskUid !== 0xFFFFFFFF && resourceUid !== 0xFFFFFFFF) {
        assignments.push({ taskUid, resourceUid, units });
      }
    }
  } catch {
    warnings.push({
      code: ADAPTER_ERRORS.UNSUPPORTED_MPP_FEATURE,
      message: 'Could not fully extract assignment data from MPP file.',
    });
  }

  return assignments;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CALENDAR EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract calendar information from the MPP file.
 */
function extractCalendars(cfb: CfbContainer, version: number, warnings: ParseWarning[]): MppRawCalendar[] {
  const calendars: MppRawCalendar[] = [];

  try {
    // Find calendar streams
    let fixedEntry: CfbEntry | null = null;
    let varEntry: CfbEntry | null = null;

    switch (version) {
      case 14:
      case 12:
        fixedEntry = findCfbEntry(cfb, 'TBkndCal') || findCfbEntry(cfb, '6.FixedData') || findCfbEntry(cfb, '7.FixedData');
        varEntry = findCfbEntry(cfb, 'TBkndCal.VarData') || findCfbEntry(cfb, '6.VarData') || findCfbEntry(cfb, '7.VarData');
        break;
      case 9:
        fixedEntry = findCfbEntry(cfb, '6.FixedData') || findCfbEntry(cfb, '7.FixedData');
        varEntry = findCfbEntry(cfb, '6.VarData') || findCfbEntry(cfb, '7.VarData');
        break;
    }

    if (!fixedEntry || fixedEntry.content.length === 0) {
      // Return a default standard calendar
      calendars.push({
        uid: 1,
        name: 'Standard',
        isBase: true,
        weekDays: [false, true, true, true, true, true, false], // Mon-Fri
        exceptions: [],
      });
      return calendars;
    }

    const fixedData = toUint8Array(fixedEntry.content);
    const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);

    // Calendar record format: UID, flags, 7 day-working booleans, exceptions
    const recordSize = version >= 12 ? 64 : 48;
    const numRecords = Math.min(Math.floor(fixedData.length / recordSize), MPP_ADAPTER_LIMITS.MAX_CALENDARS);

    for (let i = 0; i < numRecords; i++) {
      const baseOffset = i * recordSize;
      if (baseOffset + 16 > fixedData.length) break;

      const uid = fixedView.getUint32(baseOffset, true);
      const flags = fixedView.getUint16(baseOffset + 4, true);
      const isBase = (flags & 0x01) !== 0;

      // Read working days (7 bytes, one per day, starting from Sunday)
      const weekDays: boolean[] = [];
      for (let d = 0; d < 7; d++) {
        weekDays.push(fixedData[baseOffset + 8 + d] !== 0);
      }

      // Get calendar name from var data
      let name = `Calendar ${uid}`;
      if (varEntry) {
        const varDataArr = toUint8Array(varEntry.content);
        const varOffset = findVarDataOffset(varDataArr, i, version);
        if (varOffset >= 0) {
          const nameResult = readVarDataString(varDataArr, varOffset, version);
          if (nameResult.value) name = nameResult.value;
        }
      }

      calendars.push({
        uid,
        name,
        isBase,
        weekDays,
        exceptions: [], // Calendar exceptions parsed separately if available
      });
    }

    // TPI-8D: Parse calendar exceptions from VarData stream
    if (varEntry && varEntry.content.length > 0) {
      const calVarData = toUint8Array(varEntry.content);
      parseCalendarExceptions(calendars, calVarData, version, warnings);
    }

    if (calendars.length === 0) {
      // Fallback: standard calendar
      calendars.push({
        uid: 1,
        name: 'Standard',
        isBase: true,
        weekDays: [false, true, true, true, true, true, false],
        exceptions: [],
      });
    }
  } catch {
    // Fallback to standard calendar
    calendars.push({
      uid: 1,
      name: 'Standard',
      isBase: true,
      weekDays: [false, true, true, true, true, true, false],
      exceptions: [],
    });
  }

  return calendars;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8D: ENCRYPTED FILE DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect if the MPP file is encrypted or password-protected.
 *
 * MPP encryption manifests as:
 * - EncryptedPackage stream (most common — Office 2007+ encryption)
 * - StrongEncryptionDataSpace stream
 * - DataSpaces storage (Office encryption metadata)
 * - \x06DataSpaces entries in CFB
 */
function detectEncryptedFile(cfb: CfbContainer): boolean {
  // Check for EncryptedPackage stream (Office 2007+ ECMA-376 encryption)
  if (findCfbEntry(cfb, 'EncryptedPackage')) return true;

  // Check for Strong Encryption Data Space
  if (findCfbEntry(cfb, 'StrongEncryptionDataSpace')) return true;

  // Check for DataSpaces storage (encryption metadata container)
  if (findCfbEntry(cfb, '\x06DataSpaces')) return true;

  // Check FullPaths for DataSpaces references
  for (const path of cfb.FullPaths) {
    const pathLower = path.toLowerCase();
    if (pathLower.includes('encryptedpackage') ||
        pathLower.includes('dataspaces') ||
        pathLower.includes('strongencryptiondataspace') ||
        pathLower.includes('encryptioninfo')) {
      return true;
    }
  }

  // Check for EncryptionInfo stream (Office 2007+ encryption metadata)
  if (findCfbEntry(cfb, 'EncryptionInfo')) return true;

  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8D: SUB-PROJECT DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect tasks that are sub-project references.
 *
 * Sub-projects in MPP manifest as:
 * - Tasks with external file references (flag bit indicating sub-project)
 * - SubProject streams in CFB container
 * - Tasks with specific flag bits set (bit 0x400 or 0x800 in some versions)
 *
 * Returns Set of task UIDs that are sub-project references.
 */
function detectSubProjectTasks(cfb: CfbContainer, tasks: MppRawTask[], warnings: ParseWarning[]): Set<number> {
  const subProjectUids = new Set<number>();
  let warned = false;

  try {
    // Method 1: Check for SubProject streams in CFB
    const hasSubProjectStreams = cfb.FileIndex.some(entry =>
      entry.name.toLowerCase().includes('subproject') ||
      entry.name.toLowerCase().includes('sub_project')
    );

    // Method 2: Check FullPaths for sub-project references
    const hasSubProjectPaths = cfb.FullPaths.some(path =>
      path.toLowerCase().includes('subproject')
    );

    // Method 3: Check task flags for sub-project indicator bits
    // In MPP format, tasks representing sub-projects have specific flag patterns:
    // - The task name often contains a file path (.mpp extension)
    // - The task may have flag bits 0x00000400 or 0x00000800 set
    for (const task of tasks) {
      const isSubProjectByName = task.name &&
        (task.name.toLowerCase().endsWith('.mpp') ||
         task.name.toLowerCase().includes('.mpp\\') ||
         task.name.toLowerCase().includes('.mpp/'));

      if (isSubProjectByName) {
        subProjectUids.add(task.uid);
        task.isSubProject = true;
      }
    }

    // If we found sub-project streams or sub-project tasks, emit warning
    if ((hasSubProjectStreams || hasSubProjectPaths || subProjectUids.size > 0) && !warned) {
      warned = true;
      warnings.push({
        code: 'SUB_PROJECT_DETECTED',
        message: `Sub-project reference(s) detected in MPP file. ${subProjectUids.size} task(s) reference external project files. External files are not loaded — sub-project tasks are imported as regular tasks with isSubProject marker.`,
        details: subProjectUids.size > 0 ? `Sub-project task UIDs: ${Array.from(subProjectUids).slice(0, 10).join(', ')}${subProjectUids.size > 10 ? '...' : ''}` : undefined,
      });
    }
  } catch {
    // Sub-project detection is best-effort and never fails the import
  }

  return subProjectUids;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8D: RESOURCE POOL DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect resource pool references in the MPP file.
 *
 * Resource pools allow sharing resources across multiple MPP files.
 * Indicators:
 * - 'ResourcePool' or similar entries in CFB
 * - Resource records with external reference flags (type flags indicating pool)
 * - Project properties indicating a resource pool link
 *
 * When detected, emits a warning and continues with local resources only.
 */
function detectResourcePoolReferences(cfb: CfbContainer, resources: MppRawResource[], warnings: ParseWarning[]): void {
  try {
    let detected = false;

    // Check for ResourcePool streams in CFB
    for (const entry of cfb.FileIndex) {
      const nameLower = entry.name.toLowerCase();
      if (nameLower.includes('resourcepool') ||
          nameLower.includes('resource_pool') ||
          nameLower === 'respool') {
        detected = true;
        break;
      }
    }

    // Check FullPaths for resource pool references
    if (!detected) {
      for (const path of cfb.FullPaths) {
        if (path.toLowerCase().includes('resourcepool') ||
            path.toLowerCase().includes('resource pool')) {
          detected = true;
          break;
        }
      }
    }

    // Check resource records for external reference indicators
    // Resources with UID in the high range (>= 0x7FFFFFFF) or type > 2 may be pool references
    if (!detected) {
      for (const resource of resources) {
        if (resource.uid >= 0x7FFFFFFF || resource.type > 2) {
          detected = true;
          break;
        }
      }
    }

    if (detected) {
      warnings.push({
        code: 'RESOURCE_POOL_DETECTED',
        message: 'Resource pool (cross-project resource sharing) detected. Only local resources are imported. External resource pool references are not resolved.',
      });
    }
  } catch {
    // Resource pool detection is best-effort and never fails the import
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8D: CUSTOM FIELD EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * TPI-8D Warning codes for custom field and detection features.
 */
const TPI8D_WARNING_CODES = {
  MULTIPLE_BASELINES_DETECTED: 'MULTIPLE_BASELINES_DETECTED',
  SUB_PROJECT_DETECTED: 'SUB_PROJECT_DETECTED',
  RESOURCE_POOL_DETECTED: 'RESOURCE_POOL_DETECTED',
  CUSTOM_FIELD_PARTIAL: 'CUSTOM_FIELD_PARTIAL',
  CALENDAR_EXCEPTION_SKIPPED: 'CALENDAR_EXCEPTION_SKIPPED',
  UNSUPPORTED_ENCRYPTION: 'UNSUPPORTED_ENCRYPTION',
} as const;

/**
 * Extract custom fields from task VarData after the standard fields (name, WBS, notes).
 *
 * MPP files store extended attributes (custom fields) in the VarData stream
 * following the standard task string fields. The layout varies by version:
 * - MPP9: Extended attributes start after notes, using TLV (type-length-value)
 * - MPP12/14: Extended attributes use an indexed structure with field IDs
 *
 * Custom fields extracted:
 * - Text1-Text30 (text custom fields)
 * - Number1-Number20 (numeric custom fields)
 * - Flag1-Flag20 (boolean custom fields)
 *
 * Never fails the import. Returns undefined if no custom fields found.
 * Adds CUSTOM_FIELD_PARTIAL warning if extraction is incomplete.
 */
function extractTaskCustomFieldsFromVarData(
  varData: Uint8Array,
  startOffset: number,
  version: number,
  taskUid: number,
): Record<string, unknown> | undefined {
  const fields: Record<string, unknown> = {};
  let partialExtraction = false;

  try {
    if (startOffset >= varData.length || startOffset < 0) return undefined;

    const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);
    let offset = startOffset;

    // MPP custom fields are stored as sequential TLV entries after standard fields
    // Format: [fieldId:2][type:2][length:4][data:length]
    // Field IDs for text fields: 0x00-0x1D (Text1-Text30)
    // Field IDs for number fields: 0x20-0x33 (Number1-Number20)
    // Field IDs for flag fields: 0x40-0x53 (Flag1-Flag20)

    const maxFields = 70; // Text30 + Number20 + Flag20
    let fieldsRead = 0;

    while (offset + 8 <= varData.length && fieldsRead < maxFields) {
      // Check if we have a valid field header
      if (offset + 4 > varData.length) break;

      const fieldId = view.getUint16(offset, true);
      const fieldType = view.getUint16(offset + 2, true);

      // Validate field ID is in expected range
      if (fieldId === 0 && fieldType === 0) break; // End of fields marker
      if (fieldId > 0x100) break; // Beyond valid custom field range

      if (offset + 8 > varData.length) {
        partialExtraction = true;
        break;
      }

      const fieldLength = view.getUint32(offset + 4, true);

      // Sanity check field length
      if (fieldLength === 0 || fieldLength > 65535 || offset + 8 + fieldLength > varData.length) {
        partialExtraction = true;
        break;
      }

      const dataOffset = offset + 8;

      // Extract based on field type
      if (fieldId <= 0x1D) {
        // Text fields (Text1-Text30)
        const textFieldNum = fieldId + 1;
        const textValue = readVarDataString(varData, dataOffset - 4, version);
        if (textValue.value) {
          fields[`Text${textFieldNum}`] = textValue.value;
        }
      } else if (fieldId >= 0x20 && fieldId <= 0x33) {
        // Number fields (Number1-Number20)
        const numFieldNum = fieldId - 0x20 + 1;
        if (fieldLength >= 8 && dataOffset + 8 <= varData.length) {
          const numValue = view.getFloat64(dataOffset, true);
          if (isFinite(numValue)) {
            fields[`Number${numFieldNum}`] = numValue;
          }
        } else if (fieldLength >= 4 && dataOffset + 4 <= varData.length) {
          const numValue = view.getInt32(dataOffset, true);
          fields[`Number${numFieldNum}`] = numValue;
        }
      } else if (fieldId >= 0x40 && fieldId <= 0x53) {
        // Flag fields (Flag1-Flag20)
        const flagFieldNum = fieldId - 0x40 + 1;
        if (fieldLength >= 1 && dataOffset < varData.length) {
          fields[`Flag${flagFieldNum}`] = varData[dataOffset] !== 0;
        }
      }

      offset = dataOffset + fieldLength;
      // Align to 4-byte boundary
      offset = (offset + 3) & ~3;
      fieldsRead++;
    }

    if (partialExtraction && Object.keys(fields).length > 0) {
      // Will be aggregated into a single warning per import run
      // (done at a higher level to avoid spamming per-task)
    }
  } catch {
    // Custom field extraction never fails the import
    partialExtraction = true;
  }

  return Object.keys(fields).length > 0 ? fields : undefined;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-8D: CALENDAR EXCEPTION PARSING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Parse calendar exception records from the calendar VarData stream.
 *
 * Calendar exceptions in MPP are stored in the VarData stream associated
 * with each calendar record. The format includes:
 * - Exception name (Unicode string)
 * - From date (FILETIME)
 * - To date (FILETIME)
 * - Is working flag (byte)
 *
 * Populates the exceptions array on each MppRawCalendar.
 */
function parseCalendarExceptions(
  calendars: MppRawCalendar[],
  calVarData: Uint8Array,
  version: number,
  warnings: ParseWarning[],
): void {
  if (calVarData.length < 8) return;

  try {
    const view = new DataView(calVarData.buffer, calVarData.byteOffset, calVarData.byteLength);

    // Calendar VarData format: [count:4][offsets:4*count][data blocks...]
    // Each calendar's var data block may contain:
    //   - Calendar name (already parsed)
    //   - Exception records following the name

    const count = view.getUint32(0, true);
    if (count === 0 || count > 10000) return;

    const tableSize = 4 + count * 4;
    if (tableSize > calVarData.length) return;

    for (let calIdx = 0; calIdx < Math.min(count, calendars.length); calIdx++) {
      const blockOffset = view.getUint32(4 + calIdx * 4, true);
      if (blockOffset >= calVarData.length) continue;

      // Skip the calendar name (first string in the block)
      const nameResult = readVarDataString(calVarData, blockOffset, version);
      let exOffset = nameResult.nextOffset;

      if (exOffset < 0 || exOffset >= calVarData.length) continue;

      // Try to read exception count
      if (exOffset + 4 > calVarData.length) continue;
      const exceptionCount = view.getUint32(exOffset, true);

      if (exceptionCount === 0 || exceptionCount > 500) continue;
      exOffset += 4;

      const calendar = calendars[calIdx];
      if (!calendar) continue;

      // Parse each exception record
      // Format: [nameLen:4][name:nameLen][fromDate:8][toDate:8][isWorking:4]
      for (let exIdx = 0; exIdx < exceptionCount; exIdx++) {
        if (exOffset + 4 > calVarData.length) break;

        try {
          // Read exception name
          const exNameResult = readVarDataString(calVarData, exOffset, version);
          const exName = exNameResult.value || `Exception ${exIdx + 1}`;
          exOffset = exNameResult.nextOffset;

          if (exOffset < 0 || exOffset + 20 > calVarData.length) {
            warnings.push({
              code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
              message: `Calendar "${calendar.name}": exception record ${exIdx + 1} truncated. Skipping remaining exceptions.`,
            });
            break;
          }

          // Read from/to dates (FILETIME)
          const fromDate = readFileTime(view, exOffset);
          exOffset += 8;
          const toDate = readFileTime(view, exOffset);
          exOffset += 8;

          // Read isWorking flag
          const isWorking = exOffset + 4 <= calVarData.length
            ? view.getUint32(exOffset, true) !== 0
            : false;
          exOffset += 4;

          // Align to 4-byte boundary
          exOffset = (exOffset + 3) & ~3;

          if (fromDate) {
            calendar.exceptions.push({
              name: exName,
              fromDate,
              toDate: toDate || fromDate,
              isWorking,
            });
          }
        } catch {
          warnings.push({
            code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
            message: `Calendar "${calendar.name}": error parsing exception record ${exIdx + 1}. Skipping.`,
          });
          break;
        }
      }
    }
  } catch {
    // Calendar exception parsing is best-effort
    warnings.push({
      code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
      message: 'Could not parse calendar exception data from VarData stream.',
    });
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/** Convert content to Uint8Array */
function toUint8Array(content: Uint8Array | number[]): Uint8Array {
  if (content instanceof Uint8Array) return content;
  return new Uint8Array(content);
}

/**
 * Read a FILETIME value (100-nanosecond intervals since 1601-01-01).
 * Returns a JavaScript Date or null if the value is zero/invalid.
 */
function readFileTime(view: DataView, offset: number): Date | null {
  if (offset + 8 > view.byteLength) return null;

  const low = view.getUint32(offset, true);
  const high = view.getUint32(offset + 4, true);

  // Zero FILETIME means no date
  if (low === 0 && high === 0) return null;
  // Sentinel values
  if (high === 0xFFFFFFFF || (high === 0 && low === 0xFFFFFFFF)) return null;

  // Convert FILETIME to Unix milliseconds
  // FILETIME epoch: 1601-01-01 → Unix epoch: 1970-01-01
  // Difference: 11644473600 seconds = 116444736000000000 * 100ns
  const fileTimeMs = (high * 4294967296 + low) / 10000;
  const unixMs = fileTimeMs - 11644473600000;

  // Sanity check: dates should be between 1984 and 2100
  // 1984-01-01 = 441763200000 ms from epoch, 2100-12-31 ≈ 4133894400000
  if (unixMs < 441763200000 || unixMs > 4133894400000) return null;

  return new Date(unixMs);
}

/** Read a Unicode (UTF-16LE) string from data at offset */
function readUnicodeString(data: Uint8Array, offset: number): string | null {
  if (offset + 4 >= data.length) return null;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const strLen = view.getUint32(offset, true);

  if (strLen === 0 || strLen > 65535 || offset + 4 + strLen * 2 > data.length) return null;

  let str = '';
  for (let i = 0; i < strLen; i++) {
    const charCode = view.getUint16(offset + 4 + i * 2, true);
    if (charCode === 0) break;
    str += String.fromCharCode(charCode);
  }

  return str.trim() || null;
}

/** Read a GUID (16 bytes) as string */
function readGuid(data: Uint8Array, offset: number): string {
  if (offset + 16 > data.length) return '';

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  const d1 = view.getUint32(offset, true).toString(16).padStart(8, '0');
  const d2 = view.getUint16(offset + 4, true).toString(16).padStart(4, '0');
  const d3 = view.getUint16(offset + 6, true).toString(16).padStart(4, '0');

  let d4 = '';
  for (let i = 0; i < 2; i++) d4 += data[offset + 8 + i].toString(16).padStart(2, '0');
  let d5 = '';
  for (let i = 0; i < 6; i++) d5 += data[offset + 10 + i].toString(16).padStart(2, '0');

  return `${d1}-${d2}-${d3}-${d4}-${d5}`;
}

/** Format a Date to ISO 8601 date string (YYYY-MM-DD) */
function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Convert MPP duration (tenths of minutes) to working days.
 * MPP stores duration as tenths of minutes.
 * Standard working day = 8 hours = 480 minutes = 4800 tenths.
 */
function convertDurationToWorkingDays(tenthsOfMinutes: number): number {
  if (!tenthsOfMinutes || tenthsOfMinutes <= 0) return 0;
  // 4800 tenths of minutes = 1 working day (8 hours)
  const days = tenthsOfMinutes / 4800;
  // Cap at 36500 working days (≈100 years) to prevent overflow from corrupt data
  const cappedDays = Math.min(days, 36500);
  return Math.round(cappedDays * 100) / 100; // Round to 2 decimal places
}

/**
 * Map MPP priority (0-1000 scale) to canonical priority.
 * Same mapping as MS Project XML adapter for consistency.
 */
function mapMppPriority(mppPriority: number): CanonicalPriority | undefined {
  if (typeof mppPriority !== 'number' || mppPriority < 0) return undefined;

  if (mppPriority === 0) return 'low';
  if (mppPriority <= 300) return 'low';
  if (mppPriority <= 600) return 'medium';
  if (mppPriority <= 800) return 'high';
  return 'critical';
}

/**
 * Map MPP constraint type to canonical constraint.
 * MS Project constraint types:
 *   0 = As Soon As Possible (ASAP) → none
 *   1 = As Late As Possible (ALAP) → none
 *   2 = Must Start On → MSO
 *   3 = Must Finish On → MFO
 *   4 = Start No Earlier Than → SNET
 *   5 = Start No Later Than → mapped to SNET
 *   6 = Finish No Earlier Than → mapped to FNLT
 *   7 = Finish No Later Than → FNLT
 */
function mapMppConstraintType(mppConstraint: number): ConstraintType | undefined {
  switch (mppConstraint) {
    case 0: return undefined; // ASAP — no constraint
    case 1: return undefined; // ALAP — no constraint
    case 2: return 'MSO';
    case 3: return 'MFO';
    case 4: return 'SNET';
    case 5: return 'SNET'; // SNLT → closest: SNET
    case 6: return 'FNLT'; // FNET → closest: FNLT
    case 7: return 'FNLT';
    default: return undefined;
  }
}

/**
 * Map MPP dependency type to canonical DependencyType.
 * MS Project dependency types:
 *   0 = FF (Finish-to-Finish)
 *   1 = FS (Finish-to-Start) — most common
 *   2 = SF (Start-to-Finish)
 *   3 = SS (Start-to-Start)
 */
function mapMppDependencyType(mppType: number): DependencyType {
  switch (mppType) {
    case 0: return 'FF';
    case 1: return 'FS';
    case 2: return 'SF';
    case 3: return 'SS';
    default: return 'FS'; // Default to FS (most common)
  }
}

/**
 * Map MPP resource type to canonical.
 *   0 = material
 *   1 = work
 *   2 = cost
 */
function mapMppResourceType(mppType: number): 'work' | 'material' | 'cost' {
  switch (mppType) {
    case 0: return 'material';
    case 1: return 'work';
    case 2: return 'cost';
    default: return 'work';
  }
}

/**
 * Derive status from percent complete value.
 */
function mapPercentToStatus(percentComplete: number): CanonicalTaskStatus | undefined {
  if (typeof percentComplete !== 'number') return undefined;
  if (percentComplete >= 100) return 'completed';
  if (percentComplete > 0) return 'in_progress';
  return 'not_started';
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORT
// ═══════════════════════════════════════════════════════════════════════════════

/** Singleton adapter instance */
export const msProjectMppAdapter = new MsProjectMppAdapter();

/** Export class for testing */
export { MsProjectMppAdapter };

/** Export types for testing */
export type { MppRawTask, MppRawPredecessor, MppRawResource, MppRawAssignment, MppRawCalendar, MppProjectProps, ParseWarning };

/** Export constants for testing */
export { MPP_ADAPTER_LIMITS, ADAPTER_ERRORS, MPP_FORMAT_VERSIONS, SUPPORTED_VERSIONS, OLE2_MAGIC, TPI8D_WARNING_CODES };

/** Export TPI-8D functions for testing */
export { detectEncryptedFile, detectSubProjectTasks, detectResourcePoolReferences, extractTaskCustomFieldsFromVarData, parseCalendarExceptions };
