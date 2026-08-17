/**
 * Test: Phase 9.4 — Template Configuration (Approval & Evidence)
 *
 * Tests for:
 *   - Template save with approval config
 *   - Template save with evidence config
 *   - Template edit (update) with approval/evidence
 *   - Template load (legacy templates without config)
 *   - Validation: approval department required when approval=YES
 *   - Validation: evidence JSON format, empty labels, duplicate categories, max items
 *   - Evidence config JSON generation and version field
 *   - Backward compatibility with null/empty configs
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  validateCreateMilestone,
  validateUpdateMilestone,
  validateEvidenceConfigJson,
} from '../src/lib/project/milestone-engine';
import { parseEvidenceConfig } from '../src/lib/project-instance/activity-evidence-service';

// ─── Tests: validateCreateMilestone — Approval Validation ─────────────────────

describe('Phase 9.4: Approval Configuration Validation', () => {
  it('should fail when requires_approval=true but no approval_department_id', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
      requires_approval: true,
      approval_department_id: '',
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(true);
  });

  it('should fail when requires_approval=true and approval_department_id is null', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
      requires_approval: true,
      approval_department_id: null,
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(true);
  });

  it('should fail when requires_approval=true and approval_department_id is whitespace', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
      requires_approval: true,
      approval_department_id: '   ',
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(true);
  });

  it('should pass when requires_approval=true and valid approval_department_id', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
      requires_approval: true,
      approval_department_id: 'dept-123',
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(false);
  });

  it('should pass when requires_approval=false with no department', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
      requires_approval: false,
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(false);
  });

  it('should pass when requires_approval is undefined (defaults to false)', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test Milestone',
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(false);
  });
});


// ─── Tests: validateEvidenceConfigJson ────────────────────────────────────────

describe('Phase 9.4: Evidence Config JSON Validation', () => {
  it('should pass for empty string', () => {
    const errors = validateEvidenceConfigJson('');
    expect(errors).toHaveLength(0);
  });

  it('should fail for invalid JSON', () => {
    const errors = validateEvidenceConfigJson('not-json{');
    expect(errors.some(e => e.code === 'invalid_json')).toBe(true);
  });

  it('should fail for non-object/non-array JSON', () => {
    const errors = validateEvidenceConfigJson('"hello"');
    expect(errors.some(e => e.code === 'invalid_format')).toBe(true);
  });

  it('should pass for valid versioned format', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Control Plan', category: 'control_plan', required: true },
        { label: 'Photos', category: 'photos', required: false },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);
  });

  it('should pass for valid legacy array format', () => {
    const config = JSON.stringify([
      { label: 'Control Plan', category: 'control_plan', required: true },
    ]);
    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);
  });

  it('should fail when label is empty', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: '', category: 'control_plan', required: true },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'empty_label')).toBe(true);
  });

  it('should fail when label is missing', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { category: 'control_plan', required: true },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'empty_label')).toBe(true);
  });

  it('should fail when category is empty', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Test Doc', category: '', required: true },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'empty_category')).toBe(true);
  });

  it('should fail when category is missing', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Test Doc', required: true },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'empty_category')).toBe(true);
  });

  it('should fail for duplicate categories (case-insensitive)', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Doc A', category: 'control_plan', required: true },
        { label: 'Doc B', category: 'Control_Plan', required: false },
      ],
    });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'duplicate_category')).toBe(true);
  });

  it('should fail when more than 20 requirements', () => {
    const requirements = Array.from({ length: 21 }, (_, i) => ({
      label: `Item ${i + 1}`,
      category: `cat_${i + 1}`,
      required: true,
    }));
    const config = JSON.stringify({ version: 1, requirements });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'max_length')).toBe(true);
  });

  it('should pass with exactly 20 requirements', () => {
    const requirements = Array.from({ length: 20 }, (_, i) => ({
      label: `Item ${i + 1}`,
      category: `cat_${i + 1}`,
      required: true,
    }));
    const config = JSON.stringify({ version: 1, requirements });
    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);
  });

  it('should pass for empty requirements array', () => {
    const config = JSON.stringify({ version: 1, requirements: [] });
    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);
  });

  it('should handle requirements as non-array', () => {
    const config = JSON.stringify({ version: 1, requirements: 'not-array' });
    const errors = validateEvidenceConfigJson(config);
    expect(errors.some(e => e.code === 'invalid_format')).toBe(true);
  });
});


// ─── Tests: parseEvidenceConfig — Backward Compatibility ──────────────────────

describe('Phase 9.4: Evidence Config Parsing (Backward Compatibility)', () => {
  it('should return empty array for null', () => {
    expect(parseEvidenceConfig(null)).toEqual([]);
  });

  it('should return empty array for undefined', () => {
    expect(parseEvidenceConfig(undefined)).toEqual([]);
  });

  it('should return empty array for empty string', () => {
    expect(parseEvidenceConfig('')).toEqual([]);
  });

  it('should return empty array for whitespace-only string', () => {
    expect(parseEvidenceConfig('   ')).toEqual([]);
  });

  it('should parse versioned format (version 1)', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Control Plan', category: 'control_plan', required: true },
        { label: 'Photos', category: 'photos', required: false },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(2);
    expect(result[0].label).toBe('Control Plan');
    expect(result[0].category).toBe('control_plan');
    expect(result[0].required).toBe(true);
    expect(result[1].required).toBe(false);
  });

  it('should parse versioned format without explicit version (defaults to 1)', () => {
    const config = JSON.stringify({
      requirements: [
        { label: 'Inspection Report', category: 'inspection', required: true },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe('Inspection Report');
  });

  it('should parse legacy array format', () => {
    const config = JSON.stringify([
      { label: 'Doc A', category: 'doc_a', required: true },
      { label: 'Doc B', category: 'doc_b', required: false },
    ]);
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(2);
    expect(result[0].label).toBe('Doc A');
    expect(result[1].category).toBe('doc_b');
  });

  it('should handle unknown version (forward compatibility)', () => {
    const config = JSON.stringify({
      version: 99,
      requirements: [
        { label: 'Future Doc', category: 'future', required: true, extra_field: 'ignored' },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe('Future Doc');
  });

  it('should return empty array for invalid JSON', () => {
    expect(parseEvidenceConfig('{{invalid')).toEqual([]);
  });

  it('should filter out items with empty labels', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Valid', category: 'valid_cat', required: true },
        { label: '', category: 'empty_label', required: true },
        { label: '  ', category: 'whitespace_label', required: true },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe('Valid');
  });

  it('should filter out items with empty categories', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Valid Doc', category: 'valid', required: true },
        { label: 'No Cat', category: '', required: true },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result).toHaveLength(1);
  });

  it('should trim labels and categories', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: '  Control Plan  ', category: '  control_plan  ', required: true },
      ],
    });
    const result = parseEvidenceConfig(config);
    expect(result[0].label).toBe('Control Plan');
    expect(result[0].category).toBe('control_plan');
  });
});


// ─── Tests: validateUpdateMilestone — Approval & Evidence ─────────────────────

describe('Phase 9.4: Update Validation — Approval & Evidence', () => {
  it('should pass when requires_approval=true but approval_department_id not provided (partial update)', () => {
    // In partial update, if approval_department_id is not sent, validation should not fail
    // (the cross-field check is in the updateMilestone function itself, not validateUpdateMilestone)
    const errors = validateUpdateMilestone({
      requires_approval: true,
    });
    // validateUpdateMilestone only checks if both are provided explicitly
    // The actual cross-validation happens in updateMilestone against existing data
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(false);
  });

  it('should fail when requires_approval=true and approval_department_id explicitly empty', () => {
    const errors = validateUpdateMilestone({
      requires_approval: true,
      approval_department_id: '',
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(true);
  });

  it('should validate evidence_config when provided in update', () => {
    const errors = validateUpdateMilestone({
      evidence_config: '{{invalid-json',
    });
    expect(errors.some(e => e.field === 'evidence_config')).toBe(true);
  });

  it('should pass when evidence_config is null (clearing config)', () => {
    const errors = validateUpdateMilestone({
      evidence_config: null,
    });
    expect(errors.some(e => e.field === 'evidence_config')).toBe(false);
  });

  it('should pass when evidence_config is valid JSON in update', () => {
    const errors = validateUpdateMilestone({
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [{ label: 'Doc', category: 'cat', required: true }],
      }),
    });
    expect(errors.some(e => e.field === 'evidence_config')).toBe(false);
  });

  it('should detect duplicate categories in update evidence_config', () => {
    const errors = validateUpdateMilestone({
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [
          { label: 'Doc A', category: 'same_cat', required: true },
          { label: 'Doc B', category: 'same_cat', required: false },
        ],
      }),
    });
    expect(errors.some(e => e.code === 'duplicate_category')).toBe(true);
  });
});

// ─── Tests: validateCreateMilestone — Evidence Config ─────────────────────────

describe('Phase 9.4: Create Validation — Evidence Config', () => {
  it('should pass when evidence_config not provided', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test',
    });
    expect(errors.some(e => e.field === 'evidence_config')).toBe(false);
  });

  it('should validate evidence_config when provided in create', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test',
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [
          { label: '', category: 'cat', required: true },
        ],
      }),
    });
    expect(errors.some(e => e.code === 'empty_label')).toBe(true);
  });

  it('should pass create with valid evidence_config', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test',
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [
          { label: 'Control Plan', category: 'control_plan', required: true },
          { label: 'Photos', category: 'photos', required: false },
        ],
      }),
    });
    expect(errors.some(e => e.field === 'evidence_config')).toBe(false);
  });

  it('should validate both approval and evidence together', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test',
      requires_approval: true,
      approval_department_id: 'dept-123',
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [
          { label: 'Doc', category: 'doc_cat', required: true },
        ],
      }),
    });
    expect(errors).toHaveLength(0);
  });

  it('should report both approval and evidence errors together', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'TEST-01',
      milestone_name: 'Test',
      requires_approval: true,
      approval_department_id: '',
      evidence_config: JSON.stringify({
        version: 1,
        requirements: [
          { label: '', category: '', required: true },
        ],
      }),
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(true);
    expect(errors.some(e => e.code === 'empty_label')).toBe(true);
    expect(errors.some(e => e.code === 'empty_category')).toBe(true);
  });
});


// ─── Tests: Evidence Config JSON Generation ───────────────────────────────────

describe('Phase 9.4: Evidence Config JSON Generation & Version Field', () => {
  it('should produce valid JSON with version field from UI format', () => {
    // Simulates what the frontend JS produces
    const uiOutput = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Control Plan Document', category: 'control_plan', required: true },
        { label: 'First Article Inspection', category: 'inspection_report', required: true },
        { label: 'Process Photos', category: 'photos', required: false },
      ],
    });

    // Validate it passes backend validation
    const errors = validateEvidenceConfigJson(uiOutput);
    expect(errors).toHaveLength(0);

    // Verify parseEvidenceConfig reads it correctly
    const parsed = parseEvidenceConfig(uiOutput);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].label).toBe('Control Plan Document');
    expect(parsed[0].category).toBe('control_plan');
    expect(parsed[0].required).toBe(true);
    expect(parsed[2].required).toBe(false);
  });

  it('should roundtrip: validate → store → parse', () => {
    const original = {
      version: 1,
      requirements: [
        { label: 'Drawing Review', category: 'drawing_review', required: true },
        { label: 'Material Certificate', category: 'material_cert', required: true },
      ],
    };
    const jsonStr = JSON.stringify(original);

    // Validate
    expect(validateEvidenceConfigJson(jsonStr)).toHaveLength(0);

    // Store (would go to DB as TEXT)
    const stored = jsonStr;

    // Parse back
    const parsed = parseEvidenceConfig(stored);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].label).toBe('Drawing Review');
    expect(parsed[1].category).toBe('material_cert');
  });

  it('should handle config with only optional requirements', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Nice to have photos', category: 'photos', required: false },
        { label: 'Optional notes', category: 'notes', required: false },
      ],
    });

    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);

    const parsed = parseEvidenceConfig(config);
    expect(parsed.every(r => r.required === false)).toBe(true);
  });

  it('should handle config with single requirement', () => {
    const config = JSON.stringify({
      version: 1,
      requirements: [
        { label: 'Mandatory Report', category: 'report', required: true },
      ],
    });

    const errors = validateEvidenceConfigJson(config);
    expect(errors).toHaveLength(0);

    const parsed = parseEvidenceConfig(config);
    expect(parsed).toHaveLength(1);
  });
});

// ─── Tests: Template Load — Legacy Templates ──────────────────────────────────

describe('Phase 9.4: Legacy Template Backward Compatibility', () => {
  it('should handle milestone with requires_approval=0 (default)', () => {
    // Simulates a milestone loaded from DB where Phase 9 columns have defaults
    const milestone = {
      id: 'ms-1',
      requires_approval: 0,
      approval_department_id: null,
      evidence_config: null,
    };

    // Approval: checkbox should be unchecked (requires_approval === 1 is false)
    expect(milestone.requires_approval === 1).toBe(false);

    // Evidence: should parse to empty array
    expect(parseEvidenceConfig(milestone.evidence_config)).toEqual([]);
  });

  it('should handle milestone with empty evidence_config string', () => {
    const config = '';
    expect(parseEvidenceConfig(config)).toEqual([]);
  });

  it('should not require approval department when approval is disabled', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'LEGACY-01',
      milestone_name: 'Legacy Milestone',
      requires_approval: false,
      approval_department_id: null,
      evidence_config: null,
    });
    expect(errors.some(e => e.field === 'approval_department_id')).toBe(false);
    expect(errors.some(e => e.field === 'evidence_config')).toBe(false);
  });

  it('should pass validation for milestone with no Phase 9 fields at all', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'OLD-MS',
      milestone_name: 'Old Style Milestone',
      estimated_duration_days: 5,
    });
    // No errors related to approval or evidence
    expect(errors.filter(e => e.field === 'approval_department_id' || e.field === 'evidence_config')).toHaveLength(0);
  });
});
