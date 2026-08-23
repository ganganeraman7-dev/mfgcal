/**
 * TPI-2: Universal Timeplan Import Job Framework — Comprehensive Tests
 *
 * Tests all TPI-2 services:
 *   1. Import Job Service (state machine, CRUD, transitions)
 *   2. Format Detection Service (extension, content, validation)
 *   3. Import Profile Service (CRUD, validation, defaults)
 *   4. Adapter Registry (registration, resolution)
 *   5. Import Validation Engine (errors, warnings, cycles)
 *   6. Import Preview Engine (summary generation)
 *   7. RBAC Integration (timeplan_import resource)
 *
 * Tests do NOT cover:
 *   - Import Execution Service (requires full D1 database — integration test)
 *   - Actual file parsing (adapter-level, TPI-3+)
 *   - API routes (endpoint tests)
 */

import { describe, it, expect, beforeEach } from 'vitest';

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTS — Types
// ═══════════════════════════════════════════════════════════════════════════════

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalTimeplanResource,
  CanonicalTimeplanProject,
  CanonicalSourceMetadata,
  CanonicalValidationResult,
  ImportJobStatus,
  ImportSourceFormat,
} from '../src/lib/timeplan-import/types';
import {
  VALID_IMPORT_STATUSES,
  VALID_SOURCE_FORMATS,
  IMPORT_FILE_LIMITS,
  ALL_ALLOWED_EXTENSIONS,
  ALLOWED_EXTENSIONS,
} from '../src/lib/timeplan-import/types';

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTS — Services
// ═══════════════════════════════════════════════════════════════════════════════

import {
  isValidTransition,
  getAllowedTransitions,
  isTerminalState,
} from '../src/lib/timeplan-import/import-job-service';

import {
  detectFormat,
  validateFileSize,
  validateExtension,
} from '../src/lib/timeplan-import/format-detection-service';

import {
  VALID_TARGET_FIELDS,
} from '../src/lib/timeplan-import/import-profile-service';

import {
  adapterRegistry,
  resolveAdapter,
} from '../src/lib/timeplan-import/adapters/adapter-registry';
import type {
  TimeplanImportAdapter,
  AdapterParseInput,
  ColumnMapping,
  DetectedColumns,
} from '../src/lib/timeplan-import/adapters/adapter-registry';

import {
  validateCanonicalTimeplan,
} from '../src/lib/timeplan-import/import-validation-engine';
import type { ValidationOptions } from '../src/lib/timeplan-import/import-validation-engine';

import {
  generateImportPreview,
} from '../src/lib/timeplan-import/import-preview-engine';
import type { ImportPreview } from '../src/lib/timeplan-import/import-preview-engine';

import { can, permissions } from '../src/lib/rbac';
import type { AuditAction } from '../src/lib/audit';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function createSourceMetadata(overrides?: Partial<CanonicalSourceMetadata>): CanonicalSourceMetadata {
  return {
    format: 'excel',
    fileName: 'project-plan.xlsx',
    fileSize: 50000,
    importId: 'imp-test-001',
    rawRecordCount: 10,
    ...overrides,
  };
}

function createProject(overrides?: Partial<CanonicalTimeplanProject>): CanonicalTimeplanProject {
  return {
    externalSource: 'excel',
    projectName: 'Test Automotive Project',
    projectStart: '2026-03-01',
    projectFinish: '2026-09-30',
    ...overrides,
  };
}

function createTask(overrides?: Partial<CanonicalTimeplanItem>): CanonicalTimeplanItem {
  return {
    canonicalId: 'excel-row-1',
    externalTaskId: 'excel-row-1',
    externalSource: 'excel',
    outlineLevel: 1,
    parentCanonicalId: null,
    itemType: 'TASK',
    name: 'Design Review',
    startDate: '2026-03-01',
    finishDate: '2026-03-15',
    durationDays: 10,
    ...overrides,
  };
}

function createTimeplan(overrides?: Partial<CanonicalTimeplan>): CanonicalTimeplan {
  return {
    source: createSourceMetadata(),
    project: createProject(),
    items: [
      createTask({ canonicalId: 'task-1', externalTaskId: 'row-1', name: 'Concept Design', outlineLevel: 1, startDate: '2026-03-01', finishDate: '2026-03-15', durationDays: 10 }),
      createTask({ canonicalId: 'task-2', externalTaskId: 'row-2', name: 'Detailed Design', outlineLevel: 1, startDate: '2026-03-16', finishDate: '2026-03-30', durationDays: 10 }),
      createTask({ canonicalId: 'task-3', externalTaskId: 'row-3', name: 'Tool Design', outlineLevel: 1, startDate: '2026-04-01', finishDate: '2026-04-20', durationDays: 15 }),
    ],
    dependencies: [
      { predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FS', lagDays: 0 },
      { predecessorCanonicalId: 'task-2', successorCanonicalId: 'task-3', type: 'FS', lagDays: 0 },
    ],
    resources: [
      { externalResourceId: 'res-1', name: 'John Smith', type: 'work', group: 'Design' },
    ],
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. IMPORT JOB SERVICE — State Machine Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Import Job Service — State Machine', () => {
  describe('isValidTransition', () => {
    it('allows uploaded → analyzing', () => {
      expect(isValidTransition('uploaded', 'analyzing')).toBe(true);
    });

    it('allows uploaded → failed', () => {
      expect(isValidTransition('uploaded', 'failed')).toBe(true);
    });

    it('allows analyzing → mapping_required', () => {
      expect(isValidTransition('analyzing', 'mapping_required')).toBe(true);
    });

    it('allows analyzing → validating (skip mapping for MPP/XML)', () => {
      expect(isValidTransition('analyzing', 'validating')).toBe(true);
    });

    it('allows analyzing → failed', () => {
      expect(isValidTransition('analyzing', 'failed')).toBe(true);
    });

    it('allows mapping_required → validating', () => {
      expect(isValidTransition('mapping_required', 'validating')).toBe(true);
    });

    it('allows validating → ready', () => {
      expect(isValidTransition('validating', 'ready')).toBe(true);
    });

    it('allows validating → failed', () => {
      expect(isValidTransition('validating', 'failed')).toBe(true);
    });

    it('allows ready → importing', () => {
      expect(isValidTransition('ready', 'importing')).toBe(true);
    });

    it('allows importing → completed', () => {
      expect(isValidTransition('importing', 'completed')).toBe(true);
    });

    it('allows importing → failed', () => {
      expect(isValidTransition('importing', 'failed')).toBe(true);
    });

    it('rejects uploaded → completed (skip states)', () => {
      expect(isValidTransition('uploaded', 'completed')).toBe(false);
    });

    it('rejects completed → uploaded (backward)', () => {
      expect(isValidTransition('completed', 'uploaded')).toBe(false);
    });

    it('rejects failed → importing (from terminal)', () => {
      expect(isValidTransition('failed', 'importing')).toBe(false);
    });

    it('rejects completed → failed (terminal to terminal)', () => {
      expect(isValidTransition('completed', 'failed')).toBe(false);
    });

    it('rejects analyzing → completed (skip intermediate)', () => {
      expect(isValidTransition('analyzing', 'completed')).toBe(false);
    });

    it('rejects mapping_required → importing (skip validating+ready)', () => {
      expect(isValidTransition('mapping_required', 'importing')).toBe(false);
    });

    it('rejects ready → completed (must go through importing)', () => {
      expect(isValidTransition('ready', 'completed')).toBe(false);
    });
  });

  describe('getAllowedTransitions', () => {
    it('uploaded has two valid transitions', () => {
      const allowed = getAllowedTransitions('uploaded');
      expect(allowed).toContain('analyzing');
      expect(allowed).toContain('failed');
      expect(allowed).toHaveLength(2);
    });

    it('analyzing has four valid transitions', () => {
      const allowed = getAllowedTransitions('analyzing');
      expect(allowed).toContain('mapping_required');
      expect(allowed).toContain('transforming');
      expect(allowed).toContain('validating');
      expect(allowed).toContain('failed');
      expect(allowed).toHaveLength(4);
    });

    it('completed transitions to reconciling (TPI-7)', () => {
      expect(getAllowedTransitions('completed')).toEqual(['reconciling']);
    });

    it('failed has no valid transitions (terminal)', () => {
      expect(getAllowedTransitions('failed')).toHaveLength(0);
    });

    it('rolled_back has no valid transitions (terminal)', () => {
      expect(getAllowedTransitions('rolled_back')).toHaveLength(0);
    });
  });

  describe('isTerminalState', () => {
    it('completed is not terminal (TPI-7: can transition to reconciling)', () => {
      expect(isTerminalState('completed')).toBe(false);
    });

    it('failed is terminal', () => {
      expect(isTerminalState('failed')).toBe(true);
    });

    it('rolled_back is terminal', () => {
      expect(isTerminalState('rolled_back')).toBe(true);
    });

    it('uploaded is NOT terminal', () => {
      expect(isTerminalState('uploaded')).toBe(false);
    });

    it('analyzing is NOT terminal', () => {
      expect(isTerminalState('analyzing')).toBe(false);
    });

    it('importing is NOT terminal', () => {
      expect(isTerminalState('importing')).toBe(false);
    });

    it('ready is NOT terminal', () => {
      expect(isTerminalState('ready')).toBe(false);
    });
  });

  describe('state machine completeness', () => {
    it('every non-terminal state can reach failed', () => {
      const nonTerminal: ImportJobStatus[] = ['uploaded', 'analyzing', 'mapping_required', 'validating', 'ready', 'importing'];
      for (const state of nonTerminal) {
        expect(isValidTransition(state, 'failed')).toBe(true);
      }
    });

    it('all valid statuses are accounted for in transitions', () => {
      for (const status of VALID_IMPORT_STATUSES) {
        const transitions = getAllowedTransitions(status);
        expect(Array.isArray(transitions)).toBe(true);
      }
    });

    it('happy path: uploaded → analyzing → validating → ready → importing → completed', () => {
      expect(isValidTransition('uploaded', 'analyzing')).toBe(true);
      expect(isValidTransition('analyzing', 'validating')).toBe(true);
      expect(isValidTransition('validating', 'ready')).toBe(true);
      expect(isValidTransition('ready', 'importing')).toBe(true);
      expect(isValidTransition('importing', 'completed')).toBe(true);
    });

    it('Excel path: uploaded → analyzing → mapping_required → validating → ready → importing → completed', () => {
      expect(isValidTransition('uploaded', 'analyzing')).toBe(true);
      expect(isValidTransition('analyzing', 'mapping_required')).toBe(true);
      expect(isValidTransition('mapping_required', 'validating')).toBe(true);
      expect(isValidTransition('validating', 'ready')).toBe(true);
      expect(isValidTransition('ready', 'importing')).toBe(true);
      expect(isValidTransition('importing', 'completed')).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. FORMAT DETECTION SERVICE
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Format Detection Service', () => {
  describe('detectFormat — extension-based', () => {
    it('detects .xlsx as excel', async () => {
      const result = await detectFormat('project-plan.xlsx');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('excel');
      expect(result.data!.extension).toBe('.xlsx');
    });

    it('detects .xls as excel', async () => {
      const result = await detectFormat('legacy-plan.xls');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('excel');
      expect(result.data!.extension).toBe('.xls');
    });

    it('detects .mpp as microsoft_project_mpp', async () => {
      const result = await detectFormat('project.mpp');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_mpp');
      expect(result.data!.extension).toBe('.mpp');
    });

    it('detects .xml without content as microsoft_project_xml (medium confidence)', async () => {
      const result = await detectFormat('schedule.xml');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_xml');
      expect(result.data!.confidence).toBe('medium');
      expect(result.data!.contentVerified).toBe(false);
    });

    it('detects .xml with MS Project content as microsoft_project_xml (high confidence)', async () => {
      const xml = '<?xml version="1.0"?>\n<Project xmlns="http://schemas.microsoft.com/project">\n<Name>Test</Name>\n</Project>';
      const buffer = new TextEncoder().encode(xml).buffer;
      const result = await detectFormat('schedule.xml', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_xml');
      expect(result.data!.confidence).toBe('high');
      expect(result.data!.contentVerified).toBe(true);
    });

    it('rejects .xml with non-MS-Project content', async () => {
      const xml = '<?xml version="1.0"?>\n<catalog>\n<book>Test</book>\n</catalog>';
      const buffer = new TextEncoder().encode(xml).buffer;
      const result = await detectFormat('data.xml', buffer);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a valid Microsoft Project XML');
    });

    it('rejects .csv extension', async () => {
      const result = await detectFormat('data.csv');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unsupported file extension');
    });

    it('rejects .txt extension', async () => {
      const result = await detectFormat('notes.txt');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unsupported file extension');
    });

    it('rejects file with no extension', async () => {
      const result = await detectFormat('noextension');
      expect(result.success).toBe(false);
      expect(result.error).toContain('no extension');
    });

    it('handles case-insensitive extensions', async () => {
      const result = await detectFormat('Plan.XLSX');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('excel');
    });

    it('handles path-like filenames', async () => {
      const result = await detectFormat('some/path/to/plan.mpp');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_mpp');
    });
  });

  describe('detectFormat — content verification (magic bytes)', () => {
    it('verifies xlsx magic bytes (ZIP header)', async () => {
      // ZIP header: PK\x03\x04
      const buffer = new Uint8Array([0x50, 0x4B, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00]).buffer;
      const result = await detectFormat('plan.xlsx', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.contentVerified).toBe(true);
      expect(result.data!.confidence).toBe('high');
    });

    it('verifies xls magic bytes (OLE2 header)', async () => {
      // OLE2: D0 CF 11 E0 A1 B1 1A E1
      const buffer = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).buffer;
      const result = await detectFormat('plan.xls', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.contentVerified).toBe(true);
    });

    it('verifies mpp magic bytes (OLE2 header)', async () => {
      const buffer = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).buffer;
      const result = await detectFormat('project.mpp', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.contentVerified).toBe(true);
    });

    it('reports medium confidence when magic bytes do not match', async () => {
      const buffer = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]).buffer;
      const result = await detectFormat('plan.xlsx', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.contentVerified).toBe(false);
      expect(result.data!.confidence).toBe('medium');
    });
  });

  describe('validateFileSize', () => {
    it('accepts file within limit', () => {
      const result = validateFileSize(1024 * 1024); // 1 MB
      expect(result.success).toBe(true);
    });

    it('accepts file at exact limit', () => {
      const result = validateFileSize(IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES);
      expect(result.success).toBe(true);
    });

    it('rejects file exceeding limit', () => {
      const result = validateFileSize(IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES + 1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('exceeds maximum');
    });

    it('rejects empty file (0 bytes)', () => {
      const result = validateFileSize(0);
      expect(result.success).toBe(false);
      expect(result.error).toContain('empty');
    });

    it('rejects negative file size', () => {
      const result = validateFileSize(-1);
      expect(result.success).toBe(false);
    });
  });

  describe('validateExtension', () => {
    it('accepts .xlsx', () => {
      const result = validateExtension('file.xlsx');
      expect(result.success).toBe(true);
      expect(result.data!.extension).toBe('.xlsx');
    });

    it('accepts .xls', () => {
      const result = validateExtension('file.xls');
      expect(result.success).toBe(true);
    });

    it('accepts .mpp', () => {
      const result = validateExtension('file.mpp');
      expect(result.success).toBe(true);
    });

    it('accepts .xml', () => {
      const result = validateExtension('file.xml');
      expect(result.success).toBe(true);
    });

    it('rejects .pdf', () => {
      const result = validateExtension('file.pdf');
      expect(result.success).toBe(false);
    });

    it('rejects no extension', () => {
      const result = validateExtension('noext');
      expect(result.success).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. IMPORT PROFILE SERVICE — Target Fields
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Import Profile Service', () => {
  describe('VALID_TARGET_FIELDS', () => {
    it('contains core task fields', () => {
      expect(VALID_TARGET_FIELDS).toContain('name');
      expect(VALID_TARGET_FIELDS).toContain('startDate');
      expect(VALID_TARGET_FIELDS).toContain('finishDate');
      expect(VALID_TARGET_FIELDS).toContain('durationDays');
    });

    it('contains hierarchy fields', () => {
      expect(VALID_TARGET_FIELDS).toContain('wbs');
      expect(VALID_TARGET_FIELDS).toContain('outlineLevel');
    });

    it('contains assignment fields', () => {
      expect(VALID_TARGET_FIELDS).toContain('departmentRaw');
      expect(VALID_TARGET_FIELDS).toContain('ownerRaw');
    });

    it('contains status/priority fields', () => {
      expect(VALID_TARGET_FIELDS).toContain('priority');
      expect(VALID_TARGET_FIELDS).toContain('status');
      expect(VALID_TARGET_FIELDS).toContain('percentComplete');
    });

    it('contains constraint fields', () => {
      expect(VALID_TARGET_FIELDS).toContain('constraintType');
      expect(VALID_TARGET_FIELDS).toContain('constraintDate');
    });

    it('contains external identity field', () => {
      expect(VALID_TARGET_FIELDS).toContain('externalTaskId');
    });

    it('does not contain internal-only fields', () => {
      expect(VALID_TARGET_FIELDS).not.toContain('canonicalId');
      expect(VALID_TARGET_FIELDS).not.toContain('itemType');
      expect(VALID_TARGET_FIELDS).not.toContain('parentCanonicalId');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. ADAPTER REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Adapter Registry', () => {
  beforeEach(() => {
    adapterRegistry.clear();
  });

  const mockAdapter: TimeplanImportAdapter = {
    supportedExtensions: ['.xlsx', '.xls'],
    formatName: 'Microsoft Excel',
    sourceFormat: 'excel',
    async parse(_input: AdapterParseInput) {
      return { success: true, data: createTimeplan() };
    },
    async canParse(_buffer: ArrayBuffer, _name: string) {
      return true;
    },
  };

  describe('register', () => {
    it('registers an adapter successfully', () => {
      adapterRegistry.register(mockAdapter);
      expect(adapterRegistry.hasAdapter('excel')).toBe(true);
    });

    it('throws on duplicate registration', () => {
      adapterRegistry.register(mockAdapter);
      expect(() => adapterRegistry.register(mockAdapter)).toThrow('already registered');
    });
  });

  describe('getAdapter', () => {
    it('returns registered adapter', () => {
      adapterRegistry.register(mockAdapter);
      const adapter = adapterRegistry.getAdapter('excel');
      expect(adapter).toBe(mockAdapter);
    });

    it('returns null for unregistered format', () => {
      expect(adapterRegistry.getAdapter('excel')).toBeNull();
    });
  });

  describe('hasAdapter', () => {
    it('returns true for registered format', () => {
      adapterRegistry.register(mockAdapter);
      expect(adapterRegistry.hasAdapter('excel')).toBe(true);
    });

    it('returns false for unregistered format', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_mpp')).toBe(false);
    });
  });

  describe('getRegisteredFormats', () => {
    it('returns empty array initially', () => {
      expect(adapterRegistry.getRegisteredFormats()).toHaveLength(0);
    });

    it('returns registered formats', () => {
      adapterRegistry.register(mockAdapter);
      const formats = adapterRegistry.getRegisteredFormats();
      expect(formats).toContain('excel');
    });
  });

  describe('resolveAdapter', () => {
    it('returns success for registered format', () => {
      adapterRegistry.register(mockAdapter);
      const result = resolveAdapter('excel');
      expect(result.success).toBe(true);
      expect(result.data).toBe(mockAdapter);
    });

    it('returns error for unregistered format', () => {
      const result = resolveAdapter('microsoft_project_mpp');
      expect(result.success).toBe(false);
      expect(result.error).toContain('No adapter registered');
    });
  });

  describe('clear', () => {
    it('removes all registrations', () => {
      adapterRegistry.register(mockAdapter);
      expect(adapterRegistry.hasAdapter('excel')).toBe(true);
      adapterRegistry.clear();
      expect(adapterRegistry.hasAdapter('excel')).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. IMPORT VALIDATION ENGINE
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Import Validation Engine', () => {
  describe('valid timeplan', () => {
    it('passes validation for a well-formed timeplan', () => {
      const timeplan = createTimeplan();
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.summary.totalItems).toBe(3);
      expect(result.summary.validItems).toBe(3);
    });

    it('passes with single task', () => {
      const timeplan = createTimeplan({
        items: [createTask()],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(true);
    });

    it('passes with milestones', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', itemType: 'MILESTONE', name: 'SOP', durationDays: 0 }),
        ],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(true);
    });
  });

  describe('MISSING_TASK_NAME', () => {
    it('reports error for empty name', () => {
      const timeplan = createTimeplan({
        items: [createTask({ name: '' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.code === 'MISSING_TASK_NAME')).toBe(true);
    });

    it('reports error for whitespace-only name', () => {
      const timeplan = createTimeplan({
        items: [createTask({ name: '   ' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'MISSING_TASK_NAME')).toBe(true);
    });
  });

  describe('INVALID_DATE_FORMAT', () => {
    it('reports error for invalid startDate format', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: '01/03/2026' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DATE_FORMAT' && e.field === 'startDate')).toBe(true);
    });

    it('reports error for invalid finishDate format', () => {
      const timeplan = createTimeplan({
        items: [createTask({ finishDate: 'March 15, 2026' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DATE_FORMAT' && e.field === 'finishDate')).toBe(true);
    });

    it('reports error for impossible calendar date', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: '2026-02-30' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DATE_FORMAT')).toBe(true);
    });

    it('passes for valid ISO dates', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: '2026-03-01', finishDate: '2026-03-15' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_DATE_FORMAT')).toHaveLength(0);
    });

    it('reports error for invalid baseline dates', () => {
      const timeplan = createTimeplan({
        items: [createTask({ baseline: { baselineStart: 'bad-date' } })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DATE_FORMAT' && e.field === 'baselineStart')).toBe(true);
    });
  });

  describe('FINISH_BEFORE_START', () => {
    it('reports error when finish < start', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: '2026-03-15', finishDate: '2026-03-01' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'FINISH_BEFORE_START')).toBe(true);
    });

    it('passes when finish === start (zero duration allowed)', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: '2026-03-15', finishDate: '2026-03-15' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'FINISH_BEFORE_START')).toHaveLength(0);
    });
  });

  describe('INVALID_HIERARCHY', () => {
    it('reports error for non-existent parent reference', () => {
      const timeplan = createTimeplan({
        items: [createTask({ parentCanonicalId: 'non-existent-parent' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_HIERARCHY')).toBe(true);
    });

    it('passes for valid parent reference', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'parent', externalTaskId: 'p1', itemType: 'SUMMARY_TASK', name: 'Parent' }),
          createTask({ canonicalId: 'child', externalTaskId: 'c1', parentCanonicalId: 'parent', name: 'Child', outlineLevel: 2 }),
        ],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_HIERARCHY')).toHaveLength(0);
    });

    it('passes for null parentCanonicalId (root item)', () => {
      const timeplan = createTimeplan({
        items: [createTask({ parentCanonicalId: null })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_HIERARCHY')).toHaveLength(0);
    });
  });

  describe('DUPLICATE_EXTERNAL_ID', () => {
    it('reports error for duplicate externalTaskId', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'a', externalTaskId: 'same-id', name: 'Task A' }),
          createTask({ canonicalId: 'b', externalTaskId: 'same-id', name: 'Task B' }),
        ],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'DUPLICATE_EXTERNAL_ID')).toBe(true);
    });

    it('passes for unique externalTaskIds', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'a', externalTaskId: 'id-1', name: 'Task A' }),
          createTask({ canonicalId: 'b', externalTaskId: 'id-2', name: 'Task B' }),
        ],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'DUPLICATE_EXTERNAL_ID')).toHaveLength(0);
    });
  });

  describe('INVALID_DEPENDENCY_REFERENCE', () => {
    it('reports error for non-existent predecessor', () => {
      const timeplan = createTimeplan({
        items: [createTask({ canonicalId: 'task-1', externalTaskId: 'r1' })],
        dependencies: [{ predecessorCanonicalId: 'ghost', successorCanonicalId: 'task-1', type: 'FS', lagDays: 0 }],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DEPENDENCY_REFERENCE')).toBe(true);
    });

    it('reports error for non-existent successor', () => {
      const timeplan = createTimeplan({
        items: [createTask({ canonicalId: 'task-1', externalTaskId: 'r1' })],
        dependencies: [{ predecessorCanonicalId: 'task-1', successorCanonicalId: 'ghost', type: 'FS', lagDays: 0 }],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DEPENDENCY_REFERENCE')).toBe(true);
    });
  });

  describe('CIRCULAR_DEPENDENCY', () => {
    it('reports error for direct cycle (A → B → A)', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'a', externalTaskId: 'r1', name: 'A' }),
          createTask({ canonicalId: 'b', externalTaskId: 'r2', name: 'B' }),
        ],
        dependencies: [
          { predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS', lagDays: 0 },
          { predecessorCanonicalId: 'b', successorCanonicalId: 'a', type: 'FS', lagDays: 0 },
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'CIRCULAR_DEPENDENCY')).toBe(true);
    });

    it('reports error for indirect cycle (A → B → C → A)', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'a', externalTaskId: 'r1', name: 'A' }),
          createTask({ canonicalId: 'b', externalTaskId: 'r2', name: 'B' }),
          createTask({ canonicalId: 'c', externalTaskId: 'r3', name: 'C' }),
        ],
        dependencies: [
          { predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS', lagDays: 0 },
          { predecessorCanonicalId: 'b', successorCanonicalId: 'c', type: 'FS', lagDays: 0 },
          { predecessorCanonicalId: 'c', successorCanonicalId: 'a', type: 'FS', lagDays: 0 },
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'CIRCULAR_DEPENDENCY')).toBe(true);
    });

    it('passes for valid DAG (no cycles)', () => {
      const timeplan = createTimeplan();
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'CIRCULAR_DEPENDENCY')).toHaveLength(0);
    });
  });

  describe('INVALID_PERCENT_COMPLETE', () => {
    it('reports error for > 100', () => {
      const timeplan = createTimeplan({
        items: [createTask({ percentComplete: 150 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_PERCENT_COMPLETE')).toBe(true);
    });

    it('reports error for < 0', () => {
      const timeplan = createTimeplan({
        items: [createTask({ percentComplete: -5 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_PERCENT_COMPLETE')).toBe(true);
    });

    it('passes for 0', () => {
      const timeplan = createTimeplan({
        items: [createTask({ percentComplete: 0 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_PERCENT_COMPLETE')).toHaveLength(0);
    });

    it('passes for 100', () => {
      const timeplan = createTimeplan({
        items: [createTask({ percentComplete: 100 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_PERCENT_COMPLETE')).toHaveLength(0);
    });

    it('passes for undefined (optional)', () => {
      const timeplan = createTimeplan({
        items: [createTask({ percentComplete: undefined })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_PERCENT_COMPLETE')).toHaveLength(0);
    });
  });

  describe('INVALID_DURATION', () => {
    it('reports error for negative duration on TASK', () => {
      const timeplan = createTimeplan({
        items: [createTask({ durationDays: -5, itemType: 'TASK' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.some(e => e.code === 'INVALID_DURATION')).toBe(true);
    });

    it('passes for zero duration on MILESTONE', () => {
      const timeplan = createTimeplan({
        items: [createTask({ canonicalId: 'm1', externalTaskId: 'm1', durationDays: 0, itemType: 'MILESTONE', name: 'Gate' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_DURATION')).toHaveLength(0);
    });

    it('passes for positive duration', () => {
      const timeplan = createTimeplan({
        items: [createTask({ durationDays: 10 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.errors.filter(e => e.code === 'INVALID_DURATION')).toHaveLength(0);
    });
  });

  describe('Warnings', () => {
    it('generates MISSING_DURATION warning for tasks without duration', () => {
      const timeplan = createTimeplan({
        items: [createTask({ durationDays: undefined })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.warnings.some(w => w.code === 'MISSING_DURATION')).toBe(true);
    });

    it('generates MISSING_DATES warning for tasks without any dates', () => {
      const timeplan = createTimeplan({
        items: [createTask({ startDate: undefined, finishDate: undefined })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.warnings.some(w => w.code === 'MISSING_DATES')).toBe(true);
    });

    it('generates SUMMARY_TASK_WITH_DURATION warning', () => {
      const timeplan = createTimeplan({
        items: [createTask({ itemType: 'SUMMARY_TASK', durationDays: 20, name: 'Phase 1' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.warnings.some(w => w.code === 'SUMMARY_TASK_WITH_DURATION')).toBe(true);
    });

    it('generates UNKNOWN_DEPARTMENT warning when department not in known list', () => {
      const timeplan = createTimeplan({
        items: [createTask({ departmentRaw: 'Unknown Dept' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan, { knownDepartments: ['Engineering', 'Design'] });
      expect(result.warnings.some(w => w.code === 'UNKNOWN_DEPARTMENT')).toBe(true);
    });

    it('does not generate UNKNOWN_DEPARTMENT when department matches (case-insensitive)', () => {
      const timeplan = createTimeplan({
        items: [createTask({ departmentRaw: 'engineering' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan, { knownDepartments: ['Engineering', 'Design'] });
      expect(result.warnings.filter(w => w.code === 'UNKNOWN_DEPARTMENT')).toHaveLength(0);
    });

    it('generates UNKNOWN_OWNER warning', () => {
      const timeplan = createTimeplan({
        items: [createTask({ ownerRaw: 'Unknown Person' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan, { knownOwners: ['John Smith', 'Jane Doe'] });
      expect(result.warnings.some(w => w.code === 'UNKNOWN_OWNER')).toBe(true);
    });

    it('does not affect validity (warnings only)', () => {
      const timeplan = createTimeplan({
        items: [createTask({ durationDays: undefined, startDate: undefined, finishDate: undefined, departmentRaw: 'Unknown' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan, { knownDepartments: ['Design'] });
      expect(result.valid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('validation result structure', () => {
    it('includes correct summary counts', () => {
      const timeplan = createTimeplan();
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.summary.totalItems).toBe(3);
      expect(result.summary.errorCount).toBe(0);
      expect(result.summary.warningCount).toBeGreaterThanOrEqual(0);
    });

    it('includes sourceRow in issues when available', () => {
      const timeplan = createTimeplan({
        items: [createTask({ name: '', sourceRow: 5 })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const nameError = result.errors.find(e => e.code === 'MISSING_TASK_NAME');
      expect(nameError?.sourceRow).toBe(5);
    });

    it('includes canonicalId in issues', () => {
      const timeplan = createTimeplan({
        items: [createTask({ canonicalId: 'my-task', externalTaskId: 'r1', name: '' })],
        dependencies: [],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const nameError = result.errors.find(e => e.code === 'MISSING_TASK_NAME');
      expect(nameError?.canonicalId).toBe('my-task');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. IMPORT PREVIEW ENGINE
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Import Preview Engine', () => {
  describe('generateImportPreview', () => {
    it('generates complete preview from timeplan', () => {
      const timeplan = createTimeplan();
      const preview = generateImportPreview(timeplan);

      expect(preview.summary).toBeDefined();
      expect(preview.hierarchy).toBeDefined();
      expect(preview.dateRange).toBeDefined();
      expect(preview.resources).toBeDefined();
      expect(preview.validation).toBeDefined();
      expect(preview.sampleTasks).toBeDefined();
      expect(preview.dependencyBreakdown).toBeDefined();
    });

    it('counts items correctly by type', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', itemType: 'TASK', name: 'Task' }),
          createTask({ canonicalId: 't2', externalTaskId: 'r2', itemType: 'SUMMARY_TASK', name: 'Summary' }),
          createTask({ canonicalId: 't3', externalTaskId: 'r3', itemType: 'MILESTONE', name: 'Milestone' }),
          createTask({ canonicalId: 't4', externalTaskId: 'r4', itemType: 'TASK', name: 'Task 2' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.totalItems).toBe(4);
      expect(preview.summary.taskCount).toBe(2);
      expect(preview.summary.summaryTaskCount).toBe(1);
      expect(preview.summary.milestoneCount).toBe(1);
    });

    it('counts dependencies', () => {
      const timeplan = createTimeplan();
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.dependencyCount).toBe(2);
    });

    it('counts resources', () => {
      const timeplan = createTimeplan();
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.resourceCount).toBe(1);
    });

    it('calculates hierarchy depth', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'l1', externalTaskId: 'r1', outlineLevel: 1, name: 'Level 1' }),
          createTask({ canonicalId: 'l2', externalTaskId: 'r2', outlineLevel: 2, parentCanonicalId: 'l1', name: 'Level 2' }),
          createTask({ canonicalId: 'l3', externalTaskId: 'r3', outlineLevel: 3, parentCanonicalId: 'l2', name: 'Level 3' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.hierarchy.maxDepth).toBe(3);
      expect(preview.hierarchy.rootItemCount).toBe(1);
    });

    it('calculates date range', () => {
      const timeplan = createTimeplan();
      const preview = generateImportPreview(timeplan);
      expect(preview.dateRange.earliestStart).toBe('2026-03-01');
      expect(preview.dateRange.latestFinish).toBe('2026-04-20');
      expect(preview.dateRange.spanDays).toBeGreaterThan(0);
    });

    it('handles timeplan with no dates', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', startDate: undefined, finishDate: undefined, name: 'No dates' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.dateRange.earliestStart).toBeNull();
      expect(preview.dateRange.latestFinish).toBeNull();
      expect(preview.dateRange.spanDays).toBeNull();
      expect(preview.dateRange.itemsWithoutDates).toBe(1);
    });

    it('collects unique departments', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', departmentRaw: 'Design', name: 'A' }),
          createTask({ canonicalId: 't2', externalTaskId: 'r2', departmentRaw: 'Design', name: 'B' }),
          createTask({ canonicalId: 't3', externalTaskId: 'r3', departmentRaw: 'Tooling', name: 'C' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.resources.departments).toContain('Design');
      expect(preview.resources.departments).toContain('Tooling');
      expect(preview.resources.departments).toHaveLength(2);
    });

    it('generates sample tasks (limited to 25)', () => {
      const items: CanonicalTimeplanItem[] = [];
      for (let i = 0; i < 30; i++) {
        items.push(createTask({ canonicalId: `t-${i}`, externalTaskId: `r-${i}`, name: `Task ${i}` }));
      }
      const timeplan = createTimeplan({ items, dependencies: [] });
      const preview = generateImportPreview(timeplan);
      expect(preview.sampleTasks).toHaveLength(25);
    });

    it('calculates dependency breakdown by type', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 'a', externalTaskId: 'r1', name: 'A' }),
          createTask({ canonicalId: 'b', externalTaskId: 'r2', name: 'B' }),
          createTask({ canonicalId: 'c', externalTaskId: 'r3', name: 'C' }),
          createTask({ canonicalId: 'd', externalTaskId: 'r4', name: 'D' }),
        ],
        dependencies: [
          { predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS', lagDays: 0 },
          { predecessorCanonicalId: 'b', successorCanonicalId: 'c', type: 'SS', lagDays: 2 },
          { predecessorCanonicalId: 'c', successorCanonicalId: 'd', type: 'FF', lagDays: -1 },
        ],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.dependencyBreakdown.fs).toBe(1);
      expect(preview.dependencyBreakdown.ss).toBe(1);
      expect(preview.dependencyBreakdown.ff).toBe(1);
      expect(preview.dependencyBreakdown.sf).toBe(0);
      expect(preview.dependencyBreakdown.withLag).toBe(2);
    });

    it('includes validation summary when provided', () => {
      const timeplan = createTimeplan({
        items: [createTask({ name: '' })],
        dependencies: [],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateImportPreview(timeplan, validationResult);
      expect(preview.validation.isValid).toBe(false);
      expect(preview.validation.errorCount).toBeGreaterThan(0);
      expect(preview.validation.topErrorCodes).toContain('MISSING_TASK_NAME');
    });

    it('reports valid when no validation result provided', () => {
      const timeplan = createTimeplan();
      const preview = generateImportPreview(timeplan);
      expect(preview.validation.isValid).toBe(true);
      expect(preview.validation.errorCount).toBe(0);
    });

    it('counts items with baseline data', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', name: 'With Baseline', baseline: { baselineStart: '2026-03-01', baselineFinish: '2026-03-15' } }),
          createTask({ canonicalId: 't2', externalTaskId: 'r2', name: 'Without Baseline' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.itemsWithBaseline).toBe(1);
    });

    it('counts items with progress', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', name: 'Started', percentComplete: 50 }),
          createTask({ canonicalId: 't2', externalTaskId: 'r2', name: 'Not Started', percentComplete: 0 }),
          createTask({ canonicalId: 't3', externalTaskId: 'r3', name: 'No Progress' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.itemsWithProgress).toBe(1);
    });

    it('counts items with constraints', () => {
      const timeplan = createTimeplan({
        items: [
          createTask({ canonicalId: 't1', externalTaskId: 'r1', name: 'Constrained', constraintType: 'SNET', constraintDate: '2026-04-01' }),
          createTask({ canonicalId: 't2', externalTaskId: 'r2', name: 'None', constraintType: 'none' }),
          createTask({ canonicalId: 't3', externalTaskId: 'r3', name: 'Default' }),
        ],
        dependencies: [],
      });
      const preview = generateImportPreview(timeplan);
      expect(preview.summary.itemsWithConstraints).toBe(1);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. RBAC INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: RBAC — timeplan_import Resource', () => {
  describe('admin permissions', () => {
    it('admin can view timeplan_import', () => {
      expect(can('admin', 'timeplan_import', 'view')).toBe(true);
    });

    it('admin can create timeplan_import', () => {
      expect(can('admin', 'timeplan_import', 'create')).toBe(true);
    });

    it('admin can edit timeplan_import', () => {
      expect(can('admin', 'timeplan_import', 'edit')).toBe(true);
    });

    it('admin can delete timeplan_import', () => {
      expect(can('admin', 'timeplan_import', 'delete')).toBe(true);
    });
  });

  describe('business_development permissions (parity with admin)', () => {
    it('business_development can view timeplan_import', () => {
      expect(can('business_development', 'timeplan_import', 'view')).toBe(true);
    });

    it('business_development can create timeplan_import', () => {
      expect(can('business_development', 'timeplan_import', 'create')).toBe(true);
    });

    it('business_development can delete timeplan_import', () => {
      expect(can('business_development', 'timeplan_import', 'delete')).toBe(true);
    });
  });

  describe('management permissions', () => {
    it('management can view timeplan_import', () => {
      expect(can('management', 'timeplan_import', 'view')).toBe(true);
    });

    it('management can create timeplan_import', () => {
      expect(can('management', 'timeplan_import', 'create')).toBe(true);
    });

    it('management can delete timeplan_import', () => {
      expect(can('management', 'timeplan_import', 'delete')).toBe(true);
    });
  });

  describe('product_development permissions', () => {
    it('product_development can view timeplan_import', () => {
      expect(can('product_development', 'timeplan_import', 'view')).toBe(true);
    });

    it('product_development can create timeplan_import', () => {
      expect(can('product_development', 'timeplan_import', 'create')).toBe(true);
    });

    it('product_development cannot delete timeplan_import', () => {
      expect(can('product_development', 'timeplan_import', 'delete')).toBe(false);
    });
  });

  describe('restricted roles', () => {
    it('manufacturing_engineering cannot access timeplan_import', () => {
      expect(can('manufacturing_engineering', 'timeplan_import', 'view')).toBe(false);
      expect(can('manufacturing_engineering', 'timeplan_import', 'create')).toBe(false);
    });

    it('read_only cannot access timeplan_import', () => {
      expect(can('read_only', 'timeplan_import', 'view')).toBe(false);
      expect(can('read_only', 'timeplan_import', 'create')).toBe(false);
    });

    it('tool_engineering cannot access timeplan_import', () => {
      expect(can('tool_engineering', 'timeplan_import', 'view')).toBe(false);
    });

    it('material cannot access timeplan_import', () => {
      expect(can('material', 'timeplan_import', 'view')).toBe(false);
    });

    it('sourcing cannot access timeplan_import', () => {
      expect(can('sourcing', 'timeplan_import', 'view')).toBe(false);
    });

    it('customer_pricing cannot access timeplan_import', () => {
      expect(can('customer_pricing', 'timeplan_import', 'view')).toBe(false);
    });
  });

  describe('dynamic departments (workflow templates)', () => {
    it('dynamic department gets view-only access to timeplan_import', () => {
      expect(can('quality', 'timeplan_import', 'view')).toBe(true);
    });

    it('dynamic department cannot create timeplan_import', () => {
      expect(can('quality', 'timeplan_import', 'create')).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. AUDIT ACTION TYPES
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Audit Actions', () => {
  it('import audit actions are valid AuditAction values', () => {
    const importActions: AuditAction[] = [
      'timeplan_import.uploaded',
      'timeplan_import.mapping_submitted',
      'timeplan_import.confirmed',
      'timeplan_import.completed',
      'timeplan_import.failed',
      'timeplan_import.cancelled',
      'timeplan_import.rolled_back',
      'timeplan_import.profile_created',
      'timeplan_import.profile_updated',
      'timeplan_import.profile_deleted',
    ];

    // This test validates at compile-time that these are valid AuditAction values
    expect(importActions).toHaveLength(10);
    for (const action of importActions) {
      expect(typeof action).toBe('string');
      expect(action.startsWith('timeplan_import.')).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. CONSTANTS & TYPE CONTRACTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-2: Constants & Type Contracts', () => {
  it('VALID_IMPORT_STATUSES contains all lifecycle states', () => {
    expect(VALID_IMPORT_STATUSES).toContain('uploaded');
    expect(VALID_IMPORT_STATUSES).toContain('analyzing');
    expect(VALID_IMPORT_STATUSES).toContain('mapping_required');
    expect(VALID_IMPORT_STATUSES).toContain('validating');
    expect(VALID_IMPORT_STATUSES).toContain('ready');
    expect(VALID_IMPORT_STATUSES).toContain('importing');
    expect(VALID_IMPORT_STATUSES).toContain('completed');
    expect(VALID_IMPORT_STATUSES).toContain('failed');
    expect(VALID_IMPORT_STATUSES).toContain('rolled_back');
    expect(VALID_IMPORT_STATUSES).toContain('transforming');
    expect(VALID_IMPORT_STATUSES).toContain('preview_ready');
    expect(VALID_IMPORT_STATUSES).toContain('reconciling');
    expect(VALID_IMPORT_STATUSES).toContain('reconciliation_ready');
    expect(VALID_IMPORT_STATUSES).toContain('reconciliation_confirmed');
    expect(VALID_IMPORT_STATUSES).toContain('updating');
    expect(VALID_IMPORT_STATUSES).toContain('update_completed');
    expect(VALID_IMPORT_STATUSES).toContain('update_failed');
    expect(VALID_IMPORT_STATUSES).toHaveLength(17);
  });

  it('VALID_SOURCE_FORMATS contains V1 formats only', () => {
    expect(VALID_SOURCE_FORMATS).toContain('excel');
    expect(VALID_SOURCE_FORMATS).toContain('microsoft_project_mpp');
    expect(VALID_SOURCE_FORMATS).toContain('microsoft_project_xml');
    expect(VALID_SOURCE_FORMATS).toHaveLength(3);
  });

  it('ALLOWED_EXTENSIONS maps formats to correct extensions', () => {
    expect(ALLOWED_EXTENSIONS.excel).toContain('.xlsx');
    expect(ALLOWED_EXTENSIONS.excel).toContain('.xls');
    expect(ALLOWED_EXTENSIONS.microsoft_project_mpp).toContain('.mpp');
    expect(ALLOWED_EXTENSIONS.microsoft_project_xml).toContain('.xml');
  });

  it('ALL_ALLOWED_EXTENSIONS contains exactly 4 extensions', () => {
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xlsx');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xls');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.mpp');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xml');
    expect(ALL_ALLOWED_EXTENSIONS).toHaveLength(4);
  });

  it('IMPORT_FILE_LIMITS has reasonable values', () => {
    expect(IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024); // 50 MB
    expect(IMPORT_FILE_LIMITS.MAX_TASKS_PER_IMPORT).toBe(10000);
    expect(IMPORT_FILE_LIMITS.MAX_DEPENDENCIES_PER_IMPORT).toBe(50000);
  });
});
