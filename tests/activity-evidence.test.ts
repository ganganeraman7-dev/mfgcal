/**
 * Test: Phase 9.2 — Evidence Framework
 *
 * Tests for:
 *   - parseEvidenceConfig (legacy array, versioned format, edge cases)
 *   - createEvidenceRequirements (runtime instantiation)
 *   - validateEvidenceCompletion (submission gate)
 *   - satisfyEvidenceRequirement / unsatisfyEvidenceRequirement
 *   - autoSatisfyOnUpload
 *   - getEvidenceRequirements
 *   - getEvidenceStatusBatch
 *   - hasEvidenceRequirements
 *   - Backward compatibility (existing activities without evidence)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  parseEvidenceConfig,
  createEvidenceRequirements,
  getEvidenceRequirements,
  validateEvidenceCompletion,
  satisfyEvidenceRequirement,
  unsatisfyEvidenceRequirement,
  autoSatisfyOnUpload,
  getEvidenceStatusBatch,
  hasEvidenceRequirements,
} from '../src/lib/project-instance/activity-evidence-service';
import type { EvidenceConfigItem } from '../src/lib/project-instance/activity-evidence-service';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

const COMPANY_ID = 'company-001';
const PROJECT_ID = 'project-001';
const TASK_ID = 'task-001';
const TASK_ID_2 = 'task-002';
const TASK_ID_3 = 'task-003';
const DOC_ID = 'doc-001';
const DOC_ID_2 = 'doc-002';

interface MockRow {
  [key: string]: any;
}

class MockD1PreparedStatement {
  private db: MockD1Database;
  private sql: string;
  private binds: any[] = [];

  constructor(db: MockD1Database, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...args: any[]) {
    this.binds = args;
    return this;
  }

  async run() {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // Handle INSERT into activity_evidence_requirements
    if (this.sql.includes('INSERT INTO activity_evidence_requirements')) {
      const row: MockRow = {
        id: this.binds[0],
        company_id: this.binds[1],
        project_id: this.binds[2],
        task_id: this.binds[3],
        requirement_label: this.binds[4],
        document_category: this.binds[5],
        is_required: this.binds[6],
        is_satisfied: 0,
        satisfied_document_id: null,
        sort_order: this.binds[7],
        created_at: this.binds[8],
        updated_at: this.binds[9],
      };
      this.db.evidenceRequirements.push(row);
    }

    // Handle UPDATE for satisfy
    if (this.sql.includes('SET is_satisfied = 1') && this.sql.includes('activity_evidence_requirements')) {
      const docId = this.binds[0]; // satisfied_document_id
      const reqId = this.binds[2]; // WHERE id = ?
      const compId = this.binds[3]; // AND company_id = ?
      const req = this.db.evidenceRequirements.find(r => r.id === reqId && r.company_id === compId);
      if (req) {
        req.is_satisfied = 1;
        req.satisfied_document_id = docId;
      }
    }

    // Handle UPDATE for unsatisfy (by document_id)
    if (this.sql.includes('SET is_satisfied = 0') && this.sql.includes('satisfied_document_id = ?')) {
      const docId = this.binds[1]; // WHERE satisfied_document_id = ?
      const compId = this.binds[2]; // AND company_id = ?
      for (const req of this.db.evidenceRequirements) {
        if (req.satisfied_document_id === docId && req.company_id === compId) {
          req.is_satisfied = 0;
          req.satisfied_document_id = null;
        }
      }
    }

    return { success: true, meta: {} };
  }

  async first<T>(): Promise<T | null> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // Handle SELECT for evidence requirement by id
    if (this.sql.includes('FROM activity_evidence_requirements') && this.sql.includes('WHERE id = ?')) {
      const id = this.binds[0];
      const companyId = this.binds[1];
      const found = this.db.evidenceRequirements.find(r => r.id === id && r.company_id === companyId);
      return (found || null) as T;
    }

    // Handle SELECT for document by id
    if (this.sql.includes('FROM documents') && this.sql.includes('WHERE id = ?')) {
      const id = this.binds[0];
      const companyId = this.binds[1];
      const found = this.db.documents.find(d => d.id === id && d.company_id === companyId);
      return (found || null) as T;
    }

    // Handle COUNT for hasEvidenceRequirements
    if (this.sql.includes('COUNT(*)') && this.sql.includes('activity_evidence_requirements')) {
      const taskId = this.binds[0];
      const companyId = this.binds[1];
      const count = this.db.evidenceRequirements.filter(r => r.task_id === taskId && r.company_id === companyId).length;
      return { count } as T;
    }

    // Handle SELECT first unsatisfied for autoSatisfyOnUpload
    if (this.sql.includes('FROM activity_evidence_requirements') && this.sql.includes('document_category = ?') && this.sql.includes('is_satisfied = 0')) {
      const taskId = this.binds[0];
      const companyId = this.binds[1];
      const category = this.binds[2];
      const found = this.db.evidenceRequirements.find(r =>
        r.task_id === taskId && r.company_id === companyId &&
        r.document_category === category && r.is_satisfied === 0
      );
      return found ? { id: found.id } as T : null;
    }

    return null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // Handle SELECT all requirements for a task
    if (this.sql.includes('FROM activity_evidence_requirements') && this.sql.includes('WHERE task_id = ?') && !this.sql.includes('GROUP BY')) {
      const taskId = this.binds[0];
      const companyId = this.binds[1];
      const results = this.db.evidenceRequirements
        .filter(r => r.task_id === taskId && r.company_id === companyId)
        .sort((a, b) => a.sort_order - b.sort_order);
      return { results: results as T[] };
    }

    // Handle SELECT for unsatisfy (find by document_id)
    if (this.sql.includes('FROM activity_evidence_requirements') && this.sql.includes('WHERE satisfied_document_id = ?')) {
      const docId = this.binds[0];
      const companyId = this.binds[1];
      const results = this.db.evidenceRequirements.filter(r => r.satisfied_document_id === docId && r.company_id === companyId);
      return { results: results as T[] };
    }

    // Handle batch evidence status query (GROUP BY task_id)
    if (this.sql.includes('GROUP BY task_id')) {
      const companyId = this.binds[0];
      const taskIds = this.binds.slice(1);
      const grouped = new Map<string, { total: number; satisfied: number; required_total: number; required_satisfied: number }>();

      for (const req of this.db.evidenceRequirements) {
        if (req.company_id === companyId && taskIds.includes(req.task_id)) {
          if (!grouped.has(req.task_id)) {
            grouped.set(req.task_id, { total: 0, satisfied: 0, required_total: 0, required_satisfied: 0 });
          }
          const g = grouped.get(req.task_id)!;
          g.total++;
          if (req.is_satisfied === 1) g.satisfied++;
          if (req.is_required === 1) g.required_total++;
          if (req.is_required === 1 && req.is_satisfied === 1) g.required_satisfied++;
        }
      }

      const results: any[] = [];
      for (const [taskId, stats] of grouped) {
        results.push({ task_id: taskId, ...stats });
      }
      return { results: results as T[] };
    }

    return { results: [] };
  }
}

class MockD1Database {
  evidenceRequirements: MockRow[] = [];
  documents: MockRow[] = [];
  executedStatements: { sql: string; binds: any[] }[] = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(this, sql);
  }

  async batch(statements: any[]) {
    for (const stmt of statements) {
      await stmt.run();
    }
    return [];
  }
}

// ─── Helper to create mock DB with pre-populated data ─────────────────────────

function createMockDb(): MockD1Database {
  return new MockD1Database();
}

function addDocument(db: MockD1Database, id: string, category: string, taskId?: string, projectId?: string) {
  db.documents.push({
    id,
    company_id: COMPANY_ID,
    project_id: projectId || PROJECT_ID,
    activity_id: taskId || TASK_ID,
    category,
  });
}


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: parseEvidenceConfig — Pure Unit Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — parseEvidenceConfig', () => {
  describe('legacy array format', () => {
    it('parses a valid legacy array', () => {
      const raw = JSON.stringify([
        { label: 'Control Plan', category: 'control_plan', required: true },
        { label: 'Inspection Report', category: 'inspection_report', required: false },
      ]);
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ label: 'Control Plan', category: 'control_plan', required: true });
      expect(result[1]).toEqual({ label: 'Inspection Report', category: 'inspection_report', required: false });
    });

    it('parses legacy array with integer required field (1/0)', () => {
      const raw = JSON.stringify([
        { label: 'Photo', category: 'photos', required: 1 },
        { label: 'Notes', category: 'notes', required: 0 },
      ]);
      const result = parseEvidenceConfig(raw);
      expect(result[0].required).toBe(true);
      expect(result[1].required).toBe(false);
    });

    it('handles empty legacy array', () => {
      const result = parseEvidenceConfig('[]');
      expect(result).toEqual([]);
    });

    it('filters out invalid items in legacy array (missing label)', () => {
      const raw = JSON.stringify([
        { label: 'Valid', category: 'cat_a', required: true },
        { category: 'cat_b', required: true }, // missing label
        { label: '', category: 'cat_c', required: true }, // empty label
      ]);
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(1);
      expect(result[0].label).toBe('Valid');
    });

    it('filters out invalid items in legacy array (missing category)', () => {
      const raw = JSON.stringify([
        { label: 'Valid', category: 'cat_a', required: true },
        { label: 'No Category', required: true }, // missing category
        { label: 'Empty Category', category: '', required: false }, // empty category
      ]);
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(1);
    });
  });

  describe('versioned format (version 1)', () => {
    it('parses version 1 config correctly', () => {
      const raw = JSON.stringify({
        version: 1,
        requirements: [
          { label: 'Control Plan Document', category: 'control_plan', required: true },
          { label: 'Process Photos', category: 'photos', required: false },
        ],
      });
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(2);
      expect(result[0].label).toBe('Control Plan Document');
      expect(result[0].category).toBe('control_plan');
      expect(result[0].required).toBe(true);
      expect(result[1].required).toBe(false);
    });

    it('handles version 1 with empty requirements array', () => {
      const raw = JSON.stringify({ version: 1, requirements: [] });
      const result = parseEvidenceConfig(raw);
      expect(result).toEqual([]);
    });

    it('treats missing requirements field as empty', () => {
      const raw = JSON.stringify({ version: 1 });
      const result = parseEvidenceConfig(raw);
      expect(result).toEqual([]);
    });
  });

  describe('missing version defaults to Version 1', () => {
    it('object without version field treated as version 1', () => {
      const raw = JSON.stringify({
        requirements: [
          { label: 'Drawing', category: 'cad_drawing', required: true },
        ],
      });
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(1);
      expect(result[0].label).toBe('Drawing');
    });

    it('object with null version treated as version 1', () => {
      const raw = JSON.stringify({
        version: null,
        requirements: [
          { label: 'Photo', category: 'photos', required: false },
        ],
      });
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(1);
    });
  });

  describe('forward compatibility (unknown versions)', () => {
    it('unknown version still reads requirements array (best-effort)', () => {
      const raw = JSON.stringify({
        version: 99,
        requirements: [
          { label: 'Future Item', category: 'future_cat', required: true, minimum_files: 3, ai_validation: true },
        ],
      });
      const result = parseEvidenceConfig(raw);
      expect(result).toHaveLength(1);
      expect(result[0].label).toBe('Future Item');
      expect(result[0].category).toBe('future_cat');
      expect(result[0].required).toBe(true);
      // Extra fields are ignored
      expect((result[0] as any).minimum_files).toBeUndefined();
    });
  });

  describe('null, empty, and invalid inputs', () => {
    it('returns empty array for null', () => {
      expect(parseEvidenceConfig(null)).toEqual([]);
    });

    it('returns empty array for undefined', () => {
      expect(parseEvidenceConfig(undefined)).toEqual([]);
    });

    it('returns empty array for empty string', () => {
      expect(parseEvidenceConfig('')).toEqual([]);
    });

    it('returns empty array for whitespace-only string', () => {
      expect(parseEvidenceConfig('   ')).toEqual([]);
    });

    it('returns empty array for invalid JSON', () => {
      expect(parseEvidenceConfig('{invalid json')).toEqual([]);
    });

    it('returns empty array for non-object/non-array JSON', () => {
      expect(parseEvidenceConfig('"just a string"')).toEqual([]);
      expect(parseEvidenceConfig('42')).toEqual([]);
      expect(parseEvidenceConfig('true')).toEqual([]);
    });
  });

  describe('label and category trimming', () => {
    it('trims whitespace from label and category', () => {
      const raw = JSON.stringify([
        { label: '  Control Plan  ', category: '  control_plan  ', required: true },
      ]);
      const result = parseEvidenceConfig(raw);
      expect(result[0].label).toBe('Control Plan');
      expect(result[0].category).toBe('control_plan');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: createEvidenceRequirements — Runtime Instantiation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — createEvidenceRequirements', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('creates requirements from config items', async () => {
    const config: EvidenceConfigItem[] = [
      { label: 'Control Plan', category: 'control_plan', required: true },
      { label: 'Photos', category: 'photos', required: false },
    ];

    const result = await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);

    expect(result.success).toBe(true);
    expect(result.data!.created).toBe(2);
    expect(db.evidenceRequirements).toHaveLength(2);
    expect(db.evidenceRequirements[0].requirement_label).toBe('Control Plan');
    expect(db.evidenceRequirements[0].document_category).toBe('control_plan');
    expect(db.evidenceRequirements[0].is_required).toBe(1);
    expect(db.evidenceRequirements[0].is_satisfied).toBe(0);
    expect(db.evidenceRequirements[0].satisfied_document_id).toBeNull();
    expect(db.evidenceRequirements[0].sort_order).toBe(0);
    expect(db.evidenceRequirements[1].requirement_label).toBe('Photos');
    expect(db.evidenceRequirements[1].is_required).toBe(0);
    expect(db.evidenceRequirements[1].sort_order).toBe(1);
  });

  it('returns created: 0 for empty config', async () => {
    const result = await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, []);
    expect(result.success).toBe(true);
    expect(result.data!.created).toBe(0);
    expect(db.evidenceRequirements).toHaveLength(0);
  });

  it('assigns sequential sort_order based on array index', async () => {
    const config: EvidenceConfigItem[] = [
      { label: 'First', category: 'cat_a', required: true },
      { label: 'Second', category: 'cat_b', required: true },
      { label: 'Third', category: 'cat_c', required: false },
    ];

    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);

    expect(db.evidenceRequirements[0].sort_order).toBe(0);
    expect(db.evidenceRequirements[1].sort_order).toBe(1);
    expect(db.evidenceRequirements[2].sort_order).toBe(2);
  });

  it('assigns unique IDs to each requirement', async () => {
    const config: EvidenceConfigItem[] = [
      { label: 'A', category: 'cat_a', required: true },
      { label: 'B', category: 'cat_b', required: true },
    ];

    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);

    const ids = db.evidenceRequirements.map(r => r.id);
    expect(new Set(ids).size).toBe(2); // all unique
  });

  it('associates requirements with correct task and project', async () => {
    const config: EvidenceConfigItem[] = [
      { label: 'Item', category: 'item_cat', required: true },
    ];

    await createEvidenceRequirements(db as any, COMPANY_ID, 'my-task', 'my-project', config);

    expect(db.evidenceRequirements[0].task_id).toBe('my-task');
    expect(db.evidenceRequirements[0].project_id).toBe('my-project');
    expect(db.evidenceRequirements[0].company_id).toBe(COMPANY_ID);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: validateEvidenceCompletion — Submission Gate
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — validateEvidenceCompletion', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('returns is_complete=true when no evidence requirements exist', async () => {
    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(true);
    expect(result.total_required).toBe(0);
    expect(result.satisfied_required).toBe(0);
    expect(result.missing).toEqual([]);
  });

  it('returns is_complete=true when all required evidence is satisfied', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Control Plan', document_category: 'control_plan', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Report', document_category: 'inspection_report', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID_2, sort_order: 1 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(true);
    expect(result.total_required).toBe(2);
    expect(result.satisfied_required).toBe(2);
    expect(result.missing).toEqual([]);
  });

  it('returns is_complete=false when required evidence is missing', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Control Plan', document_category: 'control_plan', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Report', document_category: 'inspection_report', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(false);
    expect(result.total_required).toBe(2);
    expect(result.satisfied_required).toBe(1);
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0].label).toBe('Report');
    expect(result.missing[0].category).toBe('inspection_report');
  });

  it('optional evidence does NOT block submission', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Required Doc', document_category: 'required_cat', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Optional Photos', document_category: 'photos', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(true);
    expect(result.total_required).toBe(1);
    expect(result.satisfied_required).toBe(1);
    expect(result.missing).toEqual([]);
  });

  it('returns all missing items when multiple required evidence is incomplete', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Missing A', document_category: 'cat_a', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Missing B', document_category: 'cat_b', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
      { id: 'req-3', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Optional C', document_category: 'cat_c', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 2 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(false);
    expect(result.missing).toHaveLength(2);
    expect(result.missing[0].label).toBe('Missing A');
    expect(result.missing[1].label).toBe('Missing B');
  });

  it('treats is_satisfied=1 but no document_id as NOT satisfied', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Orphan', document_category: 'cat_a', is_required: 1, is_satisfied: 1, satisfied_document_id: null, sort_order: 0 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(false);
    expect(result.missing).toHaveLength(1);
  });

  it('is_complete=true when only optional requirements exist (all unsatisfied)', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Optional A', document_category: 'cat_a', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Optional B', document_category: 'cat_b', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
    );

    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(result.is_complete).toBe(true);
    expect(result.total_required).toBe(0);
    expect(result.missing).toEqual([]);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: satisfyEvidenceRequirement / unsatisfyEvidenceRequirement
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — satisfyEvidenceRequirement', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
    // Add a requirement
    db.evidenceRequirements.push({
      id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID,
      requirement_label: 'Control Plan', document_category: 'control_plan',
      is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0,
    });
    // Add a matching document
    addDocument(db, DOC_ID, 'control_plan', TASK_ID);
  });

  it('satisfies a requirement by linking a document', async () => {
    const result = await satisfyEvidenceRequirement(db as any, COMPANY_ID, 'req-1', DOC_ID);
    expect(result.success).toBe(true);
    expect(db.evidenceRequirements[0].is_satisfied).toBe(1);
    expect(db.evidenceRequirements[0].satisfied_document_id).toBe(DOC_ID);
  });

  it('returns error if requirement not found', async () => {
    const result = await satisfyEvidenceRequirement(db as any, COMPANY_ID, 'non-existent', DOC_ID);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns error if document not found', async () => {
    const result = await satisfyEvidenceRequirement(db as any, COMPANY_ID, 'req-1', 'non-existent');
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns error if document category does not match', async () => {
    // Add a document with wrong category
    addDocument(db, 'doc-wrong', 'photos', TASK_ID);
    const result = await satisfyEvidenceRequirement(db as any, COMPANY_ID, 'req-1', 'doc-wrong');
    expect(result.success).toBe(false);
    expect(result.error).toContain('does not match');
  });
});

describe('Phase 9.2 — unsatisfyEvidenceRequirement', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
    // Add a satisfied requirement
    db.evidenceRequirements.push({
      id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID,
      requirement_label: 'Control Plan', document_category: 'control_plan',
      is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0,
    });
  });

  it('resets requirement when linked document is deleted', async () => {
    const result = await unsatisfyEvidenceRequirement(db as any, COMPANY_ID, DOC_ID);
    expect(result.success).toBe(true);
    expect(result.data!.reset_count).toBe(1);
    expect(db.evidenceRequirements[0].is_satisfied).toBe(0);
    expect(db.evidenceRequirements[0].satisfied_document_id).toBeNull();
  });

  it('returns reset_count=0 when document has no linked requirements', async () => {
    const result = await unsatisfyEvidenceRequirement(db as any, COMPANY_ID, 'unlinked-doc');
    expect(result.success).toBe(true);
    expect(result.data!.reset_count).toBe(0);
  });

  it('resets multiple requirements if same document satisfies multiple', async () => {
    // Add another requirement satisfied by same document
    db.evidenceRequirements.push({
      id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID,
      requirement_label: 'Second', document_category: 'control_plan',
      is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 1,
    });

    const result = await unsatisfyEvidenceRequirement(db as any, COMPANY_ID, DOC_ID);
    expect(result.data!.reset_count).toBe(2);
    expect(db.evidenceRequirements[0].is_satisfied).toBe(0);
    expect(db.evidenceRequirements[1].is_satisfied).toBe(0);
  });
});

describe('Phase 9.2 — autoSatisfyOnUpload', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
    // Add unsatisfied requirements
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Control Plan', document_category: 'control_plan', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0 },
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Photos', document_category: 'photos', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
    );
  });

  it('auto-satisfies first matching unsatisfied requirement', async () => {
    const reqId = await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'control_plan');
    expect(reqId).toBe('req-1');
    expect(db.evidenceRequirements[0].is_satisfied).toBe(1);
    expect(db.evidenceRequirements[0].satisfied_document_id).toBe(DOC_ID);
  });

  it('returns null when no matching requirement exists', async () => {
    const reqId = await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'non_matching_category');
    expect(reqId).toBeNull();
  });

  it('does not auto-satisfy already-satisfied requirements', async () => {
    db.evidenceRequirements[0].is_satisfied = 1;
    db.evidenceRequirements[0].satisfied_document_id = 'existing-doc';

    const reqId = await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'control_plan');
    expect(reqId).toBeNull(); // no unsatisfied control_plan requirement
  });

  it('does not cross-satisfy requirements from other tasks', async () => {
    const reqId = await autoSatisfyOnUpload(db as any, COMPANY_ID, 'other-task', DOC_ID, 'control_plan');
    expect(reqId).toBeNull();
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: getEvidenceRequirements
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — getEvidenceRequirements', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('returns requirements for a task sorted by sort_order', async () => {
    db.evidenceRequirements.push(
      { id: 'req-2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Second', document_category: 'cat_b', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 1, created_at: '2026-01-01', updated_at: '2026-01-01' },
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'First', document_category: 'cat_a', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0, created_at: '2026-01-01', updated_at: '2026-01-01' },
    );

    const result = await getEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(2);
    expect(result.data![0].requirement_label).toBe('First');
    expect(result.data![0].is_required).toBe(true);
    expect(result.data![0].is_satisfied).toBe(true);
    expect(result.data![0].satisfied_document_id).toBe(DOC_ID);
    expect(result.data![1].requirement_label).toBe('Second');
  });

  it('returns empty array for task with no requirements', async () => {
    const result = await getEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result.success).toBe(true);
    expect(result.data).toEqual([]);
  });

  it('converts integer booleans to proper booleans', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Item', document_category: 'cat', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0, created_at: '2026-01-01', updated_at: '2026-01-01' },
    );

    const result = await getEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result.data![0].is_required).toBe(true);
    expect(result.data![0].is_satisfied).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: getEvidenceStatusBatch
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — getEvidenceStatusBatch', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('returns batch status for multiple tasks', async () => {
    // Task 1: 2 required (1 satisfied), 1 optional
    db.evidenceRequirements.push(
      { id: 'r1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'A', document_category: 'a', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID, sort_order: 0 },
      { id: 'r2', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'B', document_category: 'b', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 1 },
      { id: 'r3', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'C', document_category: 'c', is_required: 0, is_satisfied: 0, satisfied_document_id: null, sort_order: 2 },
    );
    // Task 2: 1 required (satisfied)
    db.evidenceRequirements.push(
      { id: 'r4', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID_2, requirement_label: 'D', document_category: 'd', is_required: 1, is_satisfied: 1, satisfied_document_id: DOC_ID_2, sort_order: 0 },
    );

    const result = await getEvidenceStatusBatch(db as any, COMPANY_ID, [TASK_ID, TASK_ID_2, TASK_ID_3]);

    // Task 1: incomplete
    const t1 = result.get(TASK_ID);
    expect(t1).toBeDefined();
    expect(t1!.total).toBe(3);
    expect(t1!.satisfied).toBe(1);
    expect(t1!.required_total).toBe(2);
    expect(t1!.required_satisfied).toBe(1);
    expect(t1!.is_complete).toBe(false);

    // Task 2: complete
    const t2 = result.get(TASK_ID_2);
    expect(t2).toBeDefined();
    expect(t2!.total).toBe(1);
    expect(t2!.required_total).toBe(1);
    expect(t2!.required_satisfied).toBe(1);
    expect(t2!.is_complete).toBe(true);

    // Task 3: no requirements (not in map)
    expect(result.has(TASK_ID_3)).toBe(false);
  });

  it('returns empty map for empty task list', async () => {
    const result = await getEvidenceStatusBatch(db as any, COMPANY_ID, []);
    expect(result.size).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: hasEvidenceRequirements
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — hasEvidenceRequirements', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('returns true when task has evidence requirements', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: COMPANY_ID, project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Item', document_category: 'cat', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0 },
    );

    const result = await hasEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result).toBe(true);
  });

  it('returns false when task has no evidence requirements', async () => {
    const result = await hasEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result).toBe(false);
  });

  it('is scoped by company_id (other company requirements dont count)', async () => {
    db.evidenceRequirements.push(
      { id: 'req-1', company_id: 'other-company', project_id: PROJECT_ID, task_id: TASK_ID, requirement_label: 'Item', document_category: 'cat', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0 },
    );

    const result = await hasEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);
    expect(result).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Backward Compatibility
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — Backward Compatibility', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('activities with no evidence requirements pass validation automatically', async () => {
    // No requirements in DB for this task
    const result = await validateEvidenceCompletion(db as any, COMPANY_ID, 'legacy-task-no-evidence');
    expect(result.is_complete).toBe(true);
    expect(result.total_required).toBe(0);
    expect(result.missing).toEqual([]);
  });

  it('existing projects without evidence_config produce no requirements', () => {
    // Parsing null evidence_config returns empty array
    const config = parseEvidenceConfig(null);
    expect(config).toEqual([]);
  });

  it('createEvidenceRequirements with empty config is a no-op', async () => {
    const result = await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, []);
    expect(result.success).toBe(true);
    expect(result.data!.created).toBe(0);
    expect(db.evidenceRequirements).toHaveLength(0);
  });

  it('getEvidenceStatusBatch returns empty map for tasks with no requirements', async () => {
    const result = await getEvidenceStatusBatch(db as any, COMPANY_ID, [TASK_ID, TASK_ID_2]);
    expect(result.size).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: Integration Scenarios (End-to-End Logic)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9.2 — Integration Scenarios', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = createMockDb();
  });

  it('full lifecycle: create → upload → validate → submit', async () => {
    // Step 1: Parse config from template
    const raw = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Control Plan', category: 'control_plan', required: true },
        { label: 'Photos', category: 'photos', required: false },
      ],
    });
    const config = parseEvidenceConfig(raw);
    expect(config).toHaveLength(2);

    // Step 2: Create requirements
    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);
    expect(db.evidenceRequirements).toHaveLength(2);

    // Step 3: Validate before upload — should fail
    let validation = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(validation.is_complete).toBe(false);
    expect(validation.missing).toHaveLength(1); // only required one missing

    // Step 4: Upload document matching required category
    addDocument(db, DOC_ID, 'control_plan', TASK_ID);
    const satisfiedId = await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'control_plan');
    expect(satisfiedId).toBe(db.evidenceRequirements[0].id);

    // Step 5: Validate after upload — should pass
    validation = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(validation.is_complete).toBe(true);
  });

  it('document deletion breaks evidence completion', async () => {
    // Setup: create and satisfy
    const config: EvidenceConfigItem[] = [
      { label: 'Report', category: 'inspection_report', required: true },
    ];
    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);
    addDocument(db, DOC_ID, 'inspection_report', TASK_ID);
    await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'inspection_report');

    // Verify satisfied
    let validation = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(validation.is_complete).toBe(true);

    // Delete document → unsatisfy
    await unsatisfyEvidenceRequirement(db as any, COMPANY_ID, DOC_ID);

    // Verify no longer satisfied
    validation = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(validation.is_complete).toBe(false);
    expect(validation.missing).toHaveLength(1);
  });

  it('legacy format parsed and instantiated correctly', async () => {
    const raw = JSON.stringify([
      { label: 'Legacy Item 1', category: 'legacy_cat', required: true },
      { label: 'Legacy Item 2', category: 'legacy_other', required: false },
    ]);

    const config = parseEvidenceConfig(raw);
    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);

    expect(db.evidenceRequirements).toHaveLength(2);
    expect(db.evidenceRequirements[0].requirement_label).toBe('Legacy Item 1');
    expect(db.evidenceRequirements[0].is_required).toBe(1);
    expect(db.evidenceRequirements[1].requirement_label).toBe('Legacy Item 2');
    expect(db.evidenceRequirements[1].is_required).toBe(0);
  });

  it('wrong document category does not satisfy requirement', async () => {
    const config: EvidenceConfigItem[] = [
      { label: 'Control Plan', category: 'control_plan', required: true },
    ];
    await createEvidenceRequirements(db as any, COMPANY_ID, TASK_ID, PROJECT_ID, config);

    // Upload document with wrong category
    addDocument(db, DOC_ID, 'photos', TASK_ID);
    const satisfiedId = await autoSatisfyOnUpload(db as any, COMPANY_ID, TASK_ID, DOC_ID, 'photos');
    expect(satisfiedId).toBeNull(); // no 'photos' requirement

    // Still incomplete
    const validation = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);
    expect(validation.is_complete).toBe(false);
  });
});
