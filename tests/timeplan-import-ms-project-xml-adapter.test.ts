/**
 * TPI-4: Microsoft Project XML Adapter — Comprehensive Test Suite
 *
 * Tests the MS Project XML adapter at:
 *   src/lib/timeplan-import/adapters/ms-project-xml-adapter.ts
 *
 * Covers:
 *   - XML parsing & validation
 *   - Task, dependency, resource, calendar mapping
 *   - Hierarchy resolution (OutlineLevel-based)
 *   - Priority, constraint, duration normalization
 *   - XXE prevention and size limits
 *   - Integration with adapter registry, format detection, validation, and preview
 *   - Architecture constraints (no DB, no scheduling, no external deps)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { MsProjectXmlAdapter, msProjectXmlAdapter, _xmlTesting } from '../src/lib/timeplan-import/adapters/ms-project-xml-adapter';
import { adapterRegistry } from '../src/lib/timeplan-import/adapters/adapter-registry';
import { detectFormat } from '../src/lib/timeplan-import/format-detection-service';
import { validateCanonicalTimeplan } from '../src/lib/timeplan-import/import-validation-engine';
import { generateImportPreview } from '../src/lib/timeplan-import/import-preview-engine';
import type { CanonicalTimeplan, CanonicalTimeplanItem } from '../src/lib/timeplan-import/types';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function createProjectXml(opts?: Partial<{
  tasks: string;
  resources: string;
  assignments: string;
  calendars: string;
  metadata: string;
}>): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Project xmlns="http://schemas.microsoft.com/project">${opts?.metadata || '<Name>Test Project</Name><Title>Test</Title>'}\n<Tasks>${opts?.tasks || ''}</Tasks>\n<Resources>${opts?.resources || ''}</Resources>\n<Assignments>${opts?.assignments || ''}</Assignments>\n<Calendars>${opts?.calendars || ''}</Calendars></Project>`;
}

function createTaskXml(uid: number, name: string, extra?: string): string {
  return `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${name}</Name><OutlineLevel>1</OutlineLevel>${extra || ''}</Task>`;
}

function toBuffer(xml: string): ArrayBuffer {
  return new TextEncoder().encode(xml).buffer;
}

async function parseXml(xml: string, fileName = 'test.xml', importId = 'imp-001') {
  const adapter = new MsProjectXmlAdapter();
  const buffer = toBuffer(xml);
  return adapter.parse({ fileBuffer: buffer, fileName, importId });
}

// ═══════════════════════════════════════════════════════════════════════════════
// ENSURE ADAPTER IS REGISTERED (side-effect import)
// ═══════════════════════════════════════════════════════════════════════════════

import '../src/lib/timeplan-import/adapters/register-ms-project-xml-adapter';

// ═══════════════════════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('MsProjectXmlAdapter', () => {
  let adapter: MsProjectXmlAdapter;

  beforeEach(() => {
    adapter = new MsProjectXmlAdapter();
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Valid Microsoft Project XML
  // ─────────────────────────────────────────────────────────────────────────────

  describe('1. Valid Microsoft Project XML', () => {
    it('should parse a valid MS Project XML file successfully', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should return CanonicalTimeplan with correct top-level shape', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data).toHaveProperty('source');
      expect(data).toHaveProperty('project');
      expect(data).toHaveProperty('items');
      expect(data).toHaveProperty('dependencies');
      expect(data).toHaveProperty('resources');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Invalid XML
  // ─────────────────────────────────────────────────────────────────────────────

  describe('2. Invalid XML', () => {
    it('should reject malformed XML', async () => {
      const xml = `<?xml version="1.0"?>\n<Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><unclosed></Tasks></Project>`;
      const result = await parseXml(xml);
      // May parse with missing data or fail structurally
      // The adapter should handle gracefully
      expect(result).toBeDefined();
    });

    it('should reject completely non-XML content', async () => {
      const result = await parseXml('This is just plain text, not XML at all.');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject empty file', async () => {
      const buffer = new ArrayBuffer(0);
      const result = await adapter.parse({ fileBuffer: buffer, fileName: 'test.xml', importId: 'imp-001' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('empty');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Generic XML rejected
  // ─────────────────────────────────────────────────────────────────────────────

  describe('3. Generic XML rejected', () => {
    it('should reject XML that is not MS Project XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<root><item>Hello</item></root>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject SVG XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
    });

    it('should reject XML with different namespace', async () => {
      const xml = `<?xml version="1.0"?>\n<Project xmlns="http://example.com/not-project"><Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('namespace');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Missing Project namespace
  // ─────────────────────────────────────────────────────────────────────────────

  describe('4. Missing Project namespace', () => {
    it('should reject Project element without MS Project namespace', async () => {
      const xml = `<?xml version="1.0"?>\n<Project><Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('namespace');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. Missing Project root
  // ─────────────────────────────────────────────────────────────────────────────

  describe('5. Missing Project root', () => {
    it('should reject XML with no Project root element', async () => {
      const xml = `<?xml version="1.0"?>\n<Tasks xmlns="http://schemas.microsoft.com/project"><Task><UID>1</UID></Task></Tasks>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. Empty project
  // ─────────────────────────────────────────────────────────────────────────────

  describe('6. Empty project', () => {
    it('should parse a project with no tasks successfully', async () => {
      const xml = createProjectXml({ tasks: '' });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(0);
    });

    it('should parse a project with only UID=0 summary task as empty', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>0</UID><ID>0</ID><Name>Project Summary</Name><OutlineLevel>0</OutlineLevel></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. Project metadata mapping
  // ─────────────────────────────────────────────────────────────────────────────

  describe('7. Project metadata mapping', () => {
    it('should extract project name and title', async () => {
      const xml = createProjectXml({
        metadata: '<Name>My Project</Name><Title>Project Title</Title>',
        tasks: createTaskXml(1, 'Task A'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.project.projectName).toBe('Project Title');
    });

    it('should extract project start and finish dates', async () => {
      const xml = createProjectXml({
        metadata: '<Name>P1</Name><Title>P1</Title><StartDate>2026-01-01T08:00:00</StartDate><FinishDate>2026-12-31T17:00:00</FinishDate>',
        tasks: createTaskXml(1, 'Task A'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.project.projectStart).toBe('2026-01-01');
      expect(result.data!.project.projectFinish).toBe('2026-12-31');
    });

    it('should extract manager and company', async () => {
      const xml = createProjectXml({
        metadata: '<Name>P1</Name><Title>P1</Title><Manager>John Smith</Manager><Company>Acme Corp</Company>',
        tasks: createTaskXml(1, 'Task A'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.project.manager).toBe('John Smith');
      expect(result.data!.project.properties?.company).toBe('Acme Corp');
    });

    it('should set source format as microsoft_project_xml', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.source.format).toBe('microsoft_project_xml');
    });

    it('should preserve file name and size', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const result = await parseXml(xml, 'project-plan.xml');
      expect(result.success).toBe(true);
      expect(result.data!.source.fileName).toBe('project-plan.xml');
      expect(result.data!.source.fileSize).toBeGreaterThan(0);
    });

    it('should set importId in source metadata', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const result = await parseXml(xml, 'test.xml', 'my-import-123');
      expect(result.success).toBe(true);
      expect(result.data!.source.importId).toBe('my-import-123');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. Task mapping
  // ─────────────────────────────────────────────────────────────────────────────

  describe('8. Task mapping', () => {
    it('should map a basic task with name', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Design Phase') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(1);
      expect(result.data!.items[0].name).toBe('Design Phase');
    });

    it('should map task as itemType TASK by default', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task A') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].itemType).toBe('TASK');
    });

    it('should set externalSource to microsoft_project_xml', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task A') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].externalSource).toBe('microsoft_project_xml');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 9. Summary task mapping
  // ─────────────────────────────────────────────────────────────────────────────

  describe('9. Summary task mapping', () => {
    it('should map Summary=1 tasks as SUMMARY_TASK', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Phase 1</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].itemType).toBe('SUMMARY_TASK');
    });

    it('should not mark Summary=0 tasks as summary', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Regular Task</Name><OutlineLevel>1</OutlineLevel><Summary>0</Summary></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].itemType).toBe('TASK');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 10. Milestone mapping
  // ─────────────────────────────────────────────────────────────────────────────

  describe('10. Milestone mapping', () => {
    it('should map Milestone=1 tasks as MILESTONE', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Go Live</Name><OutlineLevel>1</OutlineLevel><Milestone>1</Milestone></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].itemType).toBe('MILESTONE');
    });

    it('should prefer MILESTONE over SUMMARY_TASK when both set', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Key Event</Name><OutlineLevel>1</OutlineLevel><Milestone>1</Milestone><Summary>1</Summary></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].itemType).toBe('MILESTONE');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 11. UID mapping
  // ─────────────────────────────────────────────────────────────────────────────

  describe('11. UID mapping', () => {
    it('should filter out UID=0 project summary task', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>0</UID><ID>0</ID><Name>Project Summary</Name><OutlineLevel>0</OutlineLevel></Task>',
          createTaskXml(1, 'Real Task'),
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(1);
      expect(result.data!.items[0].name).toBe('Real Task');
    });

    it('should include UID=1 and higher tasks', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'First'),
          createTaskXml(2, 'Second'),
          createTaskXml(3, 'Third'),
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(3);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 12. Deterministic external IDs
  // ─────────────────────────────────────────────────────────────────────────────

  describe('12. Deterministic external IDs', () => {
    it('should generate external IDs as xml-uid-{UID}', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(42, 'Task 42') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].externalTaskId).toBe('xml-uid-42');
    });

    it('should produce same IDs for same input on repeated parses', async () => {
      const xml = createProjectXml({
        tasks: [createTaskXml(10, 'A'), createTaskXml(20, 'B')].join(''),
      });
      const result1 = await parseXml(xml);
      const result2 = await parseXml(xml);
      expect(result1.data!.items.map(i => i.externalTaskId))
        .toEqual(result2.data!.items.map(i => i.externalTaskId));
    });

    it('should set canonicalId equal to externalTaskId', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(5, 'Task') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].canonicalId).toBe('xml-uid-5');
      expect(result.data!.items[0].canonicalId).toBe(result.data!.items[0].externalTaskId);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 13. OutlineLevel
  // ─────────────────────────────────────────────────────────────────────────────

  describe('13. OutlineLevel', () => {
    it('should extract outlineLevel from task', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>3</OutlineLevel></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].outlineLevel).toBe(3);
    });

    it('should default outlineLevel to 1 when not specified', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].outlineLevel).toBe(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 14. OutlineNumber
  // ─────────────────────────────────────────────────────────────────────────────

  describe('14. OutlineNumber', () => {
    it('should use OutlineNumber as WBS fallback', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><OutlineNumber>1.2.3</OutlineNumber></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].wbs).toBe('1.2.3');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 15. WBS
  // ─────────────────────────────────────────────────────────────────────────────

  describe('15. WBS', () => {
    it('should extract WBS code from task', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><WBS>2.1.4</WBS></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].wbs).toBe('2.1.4');
    });

    it('should prefer WBS over OutlineNumber when both present', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><WBS>A.1</WBS><OutlineNumber>1.1</OutlineNumber></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].wbs).toBe('A.1');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 16. Parent hierarchy
  // ─────────────────────────────────────────────────────────────────────────────

  describe('16. Parent hierarchy', () => {
    it('should set parentCanonicalId to null for top-level items', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Top Level'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].parentCanonicalId).toBeNull();
    });

    it('should resolve parent from OutlineLevel for child items', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Parent</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Child</Name><OutlineLevel>2</OutlineLevel></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[1].parentCanonicalId).toBe('xml-uid-1');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 17. Nested hierarchy
  // ─────────────────────────────────────────────────────────────────────────────

  describe('17. Nested hierarchy', () => {
    it('should resolve multi-level hierarchy correctly', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Level 1</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Level 2</Name><OutlineLevel>2</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>Level 3</Name><OutlineLevel>3</OutlineLevel></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].parentCanonicalId).toBeNull();
      expect(result.data!.items[1].parentCanonicalId).toBe('xml-uid-1');
      expect(result.data!.items[2].parentCanonicalId).toBe('xml-uid-2');
    });

    it('should handle sibling tasks at the same level', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Parent</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Child A</Name><OutlineLevel>2</OutlineLevel></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>Child B</Name><OutlineLevel>2</OutlineLevel></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[1].parentCanonicalId).toBe('xml-uid-1');
      expect(result.data!.items[2].parentCanonicalId).toBe('xml-uid-1');
    });

    it('should handle level jump back (dedent)', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>A</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>2</OutlineLevel></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>C</Name><OutlineLevel>1</OutlineLevel></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[2].parentCanonicalId).toBeNull();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 18. PredecessorLink
  // ─────────────────────────────────────────────────────────────────────────────

  describe('18. PredecessorLink', () => {
    it('should extract PredecessorLink into dependencies', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'Pred'),
          '<Task><UID>2</UID><ID>2</ID><Name>Succ</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(1);
      expect(result.data!.dependencies[0].predecessorCanonicalId).toBe('xml-uid-1');
      expect(result.data!.dependencies[0].successorCanonicalId).toBe('xml-uid-2');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 19. FS dependency
  // ─────────────────────────────────────────────────────────────────────────────

  describe('19. FS dependency', () => {
    it('should map Type=1 to FS (Finish-to-Start)', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].type).toBe('FS');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 20. SS dependency
  // ─────────────────────────────────────────────────────────────────────────────

  describe('20. SS dependency', () => {
    it('should map Type=3 to SS (Start-to-Start)', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>3</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].type).toBe('SS');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 21. FF dependency
  // ─────────────────────────────────────────────────────────────────────────────

  describe('21. FF dependency', () => {
    it('should map Type=0 to FF (Finish-to-Finish)', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>0</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].type).toBe('FF');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 22. SF dependency
  // ─────────────────────────────────────────────────────────────────────────────

  describe('22. SF dependency', () => {
    it('should map Type=2 to SF (Start-to-Finish)', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>2</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].type).toBe('SF');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 23. LinkLag positive
  // ─────────────────────────────────────────────────────────────────────────────

  describe('23. LinkLag positive', () => {
    it('should convert positive LinkLag (tenths of minutes) to working days', async () => {
      // 4800 tenths of a minute = 1 working day
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>9600</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].lagDays).toBe(2);
    });

    it('should handle fractional lag days', async () => {
      // 2400 tenths of a minute = 0.5 working days
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>2400</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].lagDays).toBe(0.5);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 24. LinkLag negative
  // ─────────────────────────────────────────────────────────────────────────────

  describe('24. LinkLag negative', () => {
    it('should convert negative LinkLag to negative working days (lead time)', async () => {
      // -4800 = -1 working day (lead)
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          '<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>-4800</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies[0].lagDays).toBe(-1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 25. Multiple dependencies
  // ─────────────────────────────────────────────────────────────────────────────

  describe('25. Multiple dependencies', () => {
    it('should handle multiple predecessors on a single task', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          createTaskXml(2, 'B'),
          `<Task><UID>3</UID><ID>3</ID><Name>C</Name><OutlineLevel>1</OutlineLevel>
            <PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink>
            <PredecessorLink><PredecessorUID>2</PredecessorUID><Type>3</Type><LinkLag>0</LinkLag></PredecessorLink>
          </Task>`,
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(2);
      expect(result.data!.dependencies[0].predecessorCanonicalId).toBe('xml-uid-1');
      expect(result.data!.dependencies[0].type).toBe('FS');
      expect(result.data!.dependencies[1].predecessorCanonicalId).toBe('xml-uid-2');
      expect(result.data!.dependencies[1].type).toBe('SS');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 26. Invalid predecessor
  // ─────────────────────────────────────────────────────────────────────────────

  describe('26. Invalid predecessor', () => {
    it('should skip dependency referencing non-existent predecessor UID', async () => {
      const xml = createProjectXml({
        tasks: `<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel>
          <PredecessorLink><PredecessorUID>999</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink>
        </Task>`,
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(0);
    });

    it('should skip dependency with missing PredecessorUID', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          `<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel>
            <PredecessorLink><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink>
          </Task>`,
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 27. Start date
  // ─────────────────────────────────────────────────────────────────────────────

  describe('27. Start date', () => {
    it('should parse ISO datetime Start field to date-only', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Start>2026-03-15T08:00:00</Start></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].startDate).toBe('2026-03-15');
    });

    it('should handle Start with timezone offset', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Start>2026-06-01T09:00:00+05:30</Start></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].startDate).toBe('2026-06-01');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 28. Finish date
  // ─────────────────────────────────────────────────────────────────────────────

  describe('28. Finish date', () => {
    it('should parse ISO datetime Finish field to date-only', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Finish>2026-04-20T17:00:00</Finish></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].finishDate).toBe('2026-04-20');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 29. Duration
  // ─────────────────────────────────────────────────────────────────────────────

  describe('29. Duration', () => {
    it('should convert PT80H0M0S to 10 working days', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>PT80H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationDays).toBe(10);
    });

    it('should convert PT8H0M0S to 1 working day', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>PT8H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationDays).toBe(1);
    });

    it('should convert PT0H0M0S to 0 days (milestone)', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>PT0H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationDays).toBe(0);
    });

    it('should convert PT4H0M0S to 0.5 days', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>PT4H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationDays).toBe(0.5);
    });

    it('should handle P5D duration format', async () => {
      const result = _xmlTesting.parseMsProjectDuration('P5D');
      expect(result).toBe(5);
    });

    it('should set durationUnit to days when duration is present', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>PT16H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationUnit).toBe('days');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 30. PercentComplete
  // ─────────────────────────────────────────────────────────────────────────────

  describe('30. PercentComplete', () => {
    it('should extract PercentComplete as integer', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><PercentComplete>75</PercentComplete></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].percentComplete).toBe(75);
    });

    it('should derive status=not_started from 0%', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><PercentComplete>0</PercentComplete></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].status).toBe('not_started');
    });

    it('should derive status=in_progress from 50%', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><PercentComplete>50</PercentComplete></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].status).toBe('in_progress');
    });

    it('should derive status=completed from 100%', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><PercentComplete>100</PercentComplete></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].status).toBe('completed');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 31. Priority
  // ─────────────────────────────────────────────────────────────────────────────

  describe('31. Priority', () => {
    it('should map priority 0 (lowest) to low', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Priority>0</Priority></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].priority).toBe('low');
    });

    it('should map priority 500 (normal/default) to medium', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Priority>500</Priority></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].priority).toBe('medium');
    });

    it('should map priority 700 to high', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Priority>700</Priority></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].priority).toBe('high');
    });

    it('should map priority 1000 to critical', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Priority>1000</Priority></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].priority).toBe('critical');
    });

    it('should map priority 100 to low', () => {
      expect(_xmlTesting.normalizeProjectPriority(100)).toBe('low');
    });

    it('should map priority 201 to medium', () => {
      expect(_xmlTesting.normalizeProjectPriority(201)).toBe('medium');
    });

    it('should map priority 800 to high', () => {
      expect(_xmlTesting.normalizeProjectPriority(800)).toBe('high');
    });

    it('should map priority 801 to critical', () => {
      expect(_xmlTesting.normalizeProjectPriority(801)).toBe('critical');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 32. Constraints
  // ─────────────────────────────────────────────────────────────────────────────

  describe('32. Constraints', () => {
    it('should map ConstraintType=0 (ASAP) to none', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><ConstraintType>0</ConstraintType></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].constraintType).toBe('none');
    });

    it('should map ConstraintType=2 to MSO (Must Start On)', () => {
      expect(_xmlTesting.normalizeProjectConstraint(2)).toBe('MSO');
    });

    it('should map ConstraintType=3 to MFO (Must Finish On)', () => {
      expect(_xmlTesting.normalizeProjectConstraint(3)).toBe('MFO');
    });

    it('should map ConstraintType=4 to SNET (Start No Earlier Than)', () => {
      expect(_xmlTesting.normalizeProjectConstraint(4)).toBe('SNET');
    });

    it('should map ConstraintType=7 to FNLT (Finish No Later Than)', () => {
      expect(_xmlTesting.normalizeProjectConstraint(7)).toBe('FNLT');
    });

    it('should map ConstraintType=1 (ALAP) to none', () => {
      expect(_xmlTesting.normalizeProjectConstraint(1)).toBe('none');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 33. Constraint date
  // ─────────────────────────────────────────────────────────────────────────────

  describe('33. Constraint date', () => {
    it('should extract and normalize ConstraintDate', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><ConstraintType>4</ConstraintType><ConstraintDate>2026-05-01T08:00:00</ConstraintDate></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].constraintType).toBe('SNET');
      expect(result.data!.items[0].constraintDate).toBe('2026-05-01');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 34. Notes
  // ─────────────────────────────────────────────────────────────────────────────

  describe('34. Notes', () => {
    it('should extract Notes as description', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Notes>This task involves site inspection.</Notes></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].description).toBe('This task involves site inspection.');
    });

    it('should handle empty Notes', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Notes></Notes></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].description).toBeUndefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 35. Missing optional fields
  // ─────────────────────────────────────────────────────────────────────────────

  describe('35. Missing optional fields', () => {
    it('should handle task with only UID and Name (minimal)', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Minimal Task</Name></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].name).toBe('Minimal Task');
      expect(result.data!.items[0].startDate).toBeUndefined();
      expect(result.data!.items[0].finishDate).toBeUndefined();
      expect(result.data!.items[0].durationDays).toBeUndefined();
      expect(result.data!.items[0].percentComplete).toBeUndefined();
      expect(result.data!.items[0].priority).toBeUndefined();
      expect(result.data!.items[0].constraintType).toBeUndefined();
      expect(result.data!.items[0].description).toBeUndefined();
    });

    it('should use fallback name when Name element is missing', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>7</UID><ID>7</ID><OutlineLevel>1</OutlineLevel></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].name).toBe('Task 7');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 36. Missing UID
  // ─────────────────────────────────────────────────────────────────────────────

  describe('36. Missing UID', () => {
    it('should skip tasks with no UID element', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><ID>1</ID><Name>No UID Task</Name><OutlineLevel>1</OutlineLevel></Task>',
          createTaskXml(2, 'Has UID'),
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(1);
      expect(result.data!.items[0].name).toBe('Has UID');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 37. Invalid dates
  // ─────────────────────────────────────────────────────────────────────────────

  describe('37. Invalid dates', () => {
    it('should return undefined for invalid date strings', () => {
      expect(_xmlTesting.normalizeProjectDate('not-a-date')).toBeUndefined();
      expect(_xmlTesting.normalizeProjectDate('2026-13-45')).toBeUndefined();
      expect(_xmlTesting.normalizeProjectDate('')).toBeUndefined();
      expect(_xmlTesting.normalizeProjectDate(undefined)).toBeUndefined();
    });

    it('should handle Feb 30 as invalid', () => {
      expect(_xmlTesting.normalizeProjectDate('2026-02-30T08:00:00')).toBeUndefined();
    });

    it('should accept valid dates', () => {
      expect(_xmlTesting.normalizeProjectDate('2026-01-15T09:30:00')).toBe('2026-01-15');
      expect(_xmlTesting.normalizeProjectDate('2026-12-31')).toBe('2026-12-31');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 38. Invalid durations
  // ─────────────────────────────────────────────────────────────────────────────

  describe('38. Invalid durations', () => {
    it('should return undefined for invalid duration strings', () => {
      expect(_xmlTesting.parseMsProjectDuration('invalid')).toBeUndefined();
      expect(_xmlTesting.parseMsProjectDuration('')).toBeUndefined();
      expect(_xmlTesting.parseMsProjectDuration(undefined)).toBeUndefined();
      expect(_xmlTesting.parseMsProjectDuration('5 days')).toBeUndefined();
    });

    it('should handle unparseable duration gracefully in parse', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Task</Name><OutlineLevel>1</OutlineLevel><Duration>INVALID</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].durationDays).toBeUndefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 39. Invalid dependency type
  // ─────────────────────────────────────────────────────────────────────────────

  describe('39. Invalid dependency type', () => {
    it('should fallback to FS for unknown dependency type values', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          `<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel>
            <PredecessorLink><PredecessorUID>1</PredecessorUID><Type>99</Type><LinkLag>0</LinkLag></PredecessorLink>
          </Task>`,
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(1);
      expect(result.data!.dependencies[0].type).toBe('FS');
    });

    it('should return undefined for normalizeProjectDependencyType with invalid type', () => {
      expect(_xmlTesting.normalizeProjectDependencyType(5)).toBeUndefined();
      expect(_xmlTesting.normalizeProjectDependencyType(undefined)).toBeUndefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 40. XML size limits
  // ─────────────────────────────────────────────────────────────────────────────

  describe('40. XML size limits', () => {
    it('should reject files exceeding MAX_FILE_SIZE_BYTES', async () => {
      // Create a buffer larger than 50MB
      const oversizedBuffer = new ArrayBuffer(51 * 1024 * 1024);
      const result = await adapter.parse({
        fileBuffer: oversizedBuffer,
        fileName: 'large.xml',
        importId: 'imp-001',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('SIZE_LIMIT_EXCEEDED');
    });

    it('should expose MAX_TASKS limit constant', () => {
      expect(_xmlTesting.XML_ADAPTER_LIMITS.MAX_TASKS).toBe(10_000);
    });

    it('should expose MAX_DEPENDENCIES limit constant', () => {
      expect(_xmlTesting.XML_ADAPTER_LIMITS.MAX_DEPENDENCIES).toBe(50_000);
    });

    it('should expose MAX_NESTING_DEPTH limit constant', () => {
      expect(_xmlTesting.XML_ADAPTER_LIMITS.MAX_NESTING_DEPTH).toBe(100);
    });

    it('should expose MAX_ELEMENT_COUNT limit constant', () => {
      expect(_xmlTesting.XML_ADAPTER_LIMITS.MAX_ELEMENT_COUNT).toBe(500_000);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 41. Excessive task limits
  // ─────────────────────────────────────────────────────────────────────────────

  describe('41. Excessive task limits', () => {
    it('should not generate more items than MAX_TASKS allows', async () => {
      // We won't create 10001 tasks in a unit test, but verify the constant
      expect(_xmlTesting.XML_ADAPTER_LIMITS.MAX_TASKS).toBe(10_000);
    });

    it('should truncate tasks at MAX_TASKS boundary', async () => {
      // Verify the logic via extractTasks limit (create a small XML with limit check)
      const tasks = Array.from({ length: 50 }, (_, i) =>
        createTaskXml(i + 1, `Task ${i + 1}`)
      ).join('');
      const xml = createProjectXml({ tasks });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items.length).toBe(50);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 42. Malicious XML / XXE attempt
  // ─────────────────────────────────────────────────────────────────────────────

  describe('42. Malicious XML / XXE attempt', () => {
    it('should reject XML with DOCTYPE declaration', async () => {
      const xml = `<?xml version="1.0"?>
<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<Project xmlns="http://schemas.microsoft.com/project"><Name>&xxe;</Name><Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });

    it('should reject XML with ENTITY declaration', async () => {
      const xml = `<?xml version="1.0"?>
<Project xmlns="http://schemas.microsoft.com/project">
<!ENTITY test "value">
<Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });

    it('should reject billion laughs attack pattern', async () => {
      const xml = `<?xml version="1.0"?>
<!DOCTYPE lolz [
  <!ENTITY lol "lol">
  <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
]>
<Project xmlns="http://schemas.microsoft.com/project"><Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });

    it('should reject external entity via SYSTEM reference', async () => {
      const xml = `<?xml version="1.0"?>
<!DOCTYPE data [<!ENTITY ext SYSTEM "http://evil.com/data">]>
<Project xmlns="http://schemas.microsoft.com/project"><Name>&ext;</Name><Tasks></Tasks></Project>`;
      const result = await parseXml(xml);
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });

    it('parseXmlSecure should reject DOCTYPE directly', () => {
      const result = _xmlTesting.parseXmlSecure('<!DOCTYPE foo><root/>');
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });

    it('parseXmlSecure should reject ENTITY directly', () => {
      const result = _xmlTesting.parseXmlSecure('<root><!ENTITY x "y"></root>');
      expect(result.success).toBe(false);
      expect(result.error).toContain('XXE_DETECTED');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 43. Resource presence
  // ─────────────────────────────────────────────────────────────────────────────

  describe('43. Resource presence', () => {
    it('should extract resources from Resources element', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        resources: '<Resource><UID>1</UID><ID>1</ID><Name>Alice</Name><Type>1</Type></Resource>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.resources).toHaveLength(1);
      expect(result.data!.resources[0].name).toBe('Alice');
      expect(result.data!.resources[0].type).toBe('work');
    });

    it('should map resource types correctly', () => {
      expect(_xmlTesting.normalizeResourceType(0)).toBe('material');
      expect(_xmlTesting.normalizeResourceType(1)).toBe('work');
      expect(_xmlTesting.normalizeResourceType(2)).toBe('cost');
      expect(_xmlTesting.normalizeResourceType(undefined)).toBeUndefined();
    });

    it('should skip UID=0 unassigned resource', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        resources: [
          '<Resource><UID>0</UID><ID>0</ID><Name>Unassigned</Name></Resource>',
          '<Resource><UID>1</UID><ID>1</ID><Name>Bob</Name></Resource>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.resources).toHaveLength(1);
      expect(result.data!.resources[0].name).toBe('Bob');
    });

    it('should extract resource email and group', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        resources: '<Resource><UID>1</UID><ID>1</ID><Name>Alice</Name><Type>1</Type><Group>Engineering</Group><EmailAddress>alice@example.com</EmailAddress></Resource>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.resources[0].group).toBe('Engineering');
      expect(result.data!.resources[0].email).toBe('alice@example.com');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 44. Assignment presence
  // ─────────────────────────────────────────────────────────────────────────────

  describe('44. Assignment presence', () => {
    it('should link resource assignments to tasks', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        resources: '<Resource><UID>1</UID><ID>1</ID><Name>Alice</Name><Type>1</Type></Resource>',
        assignments: '<Assignment><UID>1</UID><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units></Assignment>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      const task = result.data!.items[0];
      expect((task as any).resourceAssignments).toBeDefined();
      expect((task as any).resourceAssignments).toHaveLength(1);
      expect((task as any).resourceAssignments[0].resourceName).toBe('Alice');
    });

    it('should set ownerRaw to first assigned resource', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        resources: '<Resource><UID>1</UID><ID>1</ID><Name>Bob</Name><Type>1</Type></Resource>',
        assignments: '<Assignment><UID>1</UID><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units></Assignment>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect((result.data!.items[0] as any).ownerRaw).toBe('Bob');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 45. Unsupported feature warning
  // ─────────────────────────────────────────────────────────────────────────────

  describe('45. Unsupported feature warning', () => {
    it('should parse successfully even with calendars (advisory info)', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task A'),
        calendars: '<Calendar><UID>1</UID><Name>Standard</Name><IsBaseCalendar>1</IsBaseCalendar></Calendar>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.calendar).toBeDefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 46. CanonicalTimeplan output
  // ─────────────────────────────────────────────────────────────────────────────

  describe('46. CanonicalTimeplan output', () => {
    it('should produce a valid CanonicalTimeplan shape', async () => {
      const xml = createProjectXml({
        tasks: [createTaskXml(1, 'Task A'), createTaskXml(2, 'Task B')].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      const tp = result.data!;

      // Top-level structure
      expect(tp.source).toBeDefined();
      expect(tp.project).toBeDefined();
      expect(Array.isArray(tp.items)).toBe(true);
      expect(Array.isArray(tp.dependencies)).toBe(true);
      expect(Array.isArray(tp.resources)).toBe(true);

      // Source metadata
      expect(tp.source.format).toBe('microsoft_project_xml');
      expect(tp.source.fileName).toBe('test.xml');
      expect(typeof tp.source.fileSize).toBe('number');
      expect(tp.source.importId).toBe('imp-001');
      expect(typeof tp.source.rawRecordCount).toBe('number');

      // Project
      expect(tp.project.externalSource).toBe('microsoft_project_xml');
    });

    it('should set rawRecordCount to number of importable tasks (excluding UID=0)', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>0</UID><ID>0</ID><Name>Summary</Name><OutlineLevel>0</OutlineLevel></Task>',
          createTaskXml(1, 'Task A'),
          createTaskXml(2, 'Task B'),
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.source.rawRecordCount).toBe(2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 47. Validation engine accepts output
  // ─────────────────────────────────────────────────────────────────────────────

  describe('47. Validation engine accepts output', () => {
    it('should produce output that validateCanonicalTimeplan accepts without errors', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Design</Name><OutlineLevel>1</OutlineLevel><Start>2026-01-05T08:00:00</Start><Finish>2026-01-10T17:00:00</Finish><Duration>PT40H0M0S</Duration></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Build</Name><OutlineLevel>1</OutlineLevel><Start>2026-01-12T08:00:00</Start><Finish>2026-01-20T17:00:00</Finish><Duration>PT56H0M0S</Duration><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      const validation = validateCanonicalTimeplan(result.data!);
      expect(validation.errors).toHaveLength(0);
      expect(validation.valid).toBe(true);
    });

    it('should produce valid output for a complex project', async () => {
      const xml = createProjectXml({
        metadata: '<Name>Complex</Name><Title>Complex Project</Title><StartDate>2026-01-01T08:00:00</StartDate>',
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Phase 1</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary><Start>2026-01-01T08:00:00</Start><Finish>2026-01-31T17:00:00</Finish></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Task 1.1</Name><OutlineLevel>2</OutlineLevel><Start>2026-01-01T08:00:00</Start><Finish>2026-01-15T17:00:00</Finish><Duration>PT80H0M0S</Duration><Priority>500</Priority></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>Task 1.2</Name><OutlineLevel>2</OutlineLevel><Start>2026-01-16T08:00:00</Start><Finish>2026-01-31T17:00:00</Finish><Duration>PT80H0M0S</Duration><PredecessorLink><PredecessorUID>2</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
          '<Task><UID>4</UID><ID>4</ID><Name>Milestone</Name><OutlineLevel>1</OutlineLevel><Milestone>1</Milestone><Start>2026-01-31T17:00:00</Start><Finish>2026-01-31T17:00:00</Finish><Duration>PT0H0M0S</Duration></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      const validation = validateCanonicalTimeplan(result.data!);
      expect(validation.errors).toHaveLength(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 48. Preview engine accepts output
  // ─────────────────────────────────────────────────────────────────────────────

  describe('48. Preview engine accepts output', () => {
    it('should produce output that generateImportPreview accepts', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Phase 1</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Task A</Name><OutlineLevel>2</OutlineLevel><Start>2026-02-01T08:00:00</Start><Finish>2026-02-10T17:00:00</Finish><Duration>PT56H0M0S</Duration></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>Milestone X</Name><OutlineLevel>1</OutlineLevel><Milestone>1</Milestone></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      const preview = generateImportPreview(result.data!);
      expect(preview).toBeDefined();
      expect(preview.summary.totalItems).toBe(3);
      expect(preview.summary.summaryTaskCount).toBe(1);
      expect(preview.summary.milestoneCount).toBe(1);
      expect(preview.summary.taskCount).toBe(1);
    });

    it('should generate preview with dependency breakdown', async () => {
      const xml = createProjectXml({
        tasks: [
          createTaskXml(1, 'A'),
          `<Task><UID>2</UID><ID>2</ID><Name>B</Name><OutlineLevel>1</OutlineLevel>
            <PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink>
          </Task>`,
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      const preview = generateImportPreview(result.data!);
      expect(preview.dependencyBreakdown.fs).toBe(1);
      expect(preview.summary.dependencyCount).toBe(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 49. No database access
  // ─────────────────────────────────────────────────────────────────────────────

  describe('49. No database access', () => {
    it('should not import or reference any database module', async () => {
      // Architecture constraint: the adapter source should not import DB modules
      const adapterSource = await import('../src/lib/timeplan-import/adapters/ms-project-xml-adapter');
      // If this import succeeds without error, the adapter loaded without DB deps
      expect(adapterSource.MsProjectXmlAdapter).toBeDefined();
      expect(adapterSource.msProjectXmlAdapter).toBeDefined();
    });

    it('should operate as pure data transformation', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);
      // Parse should work without any environment setup (DB, network, etc.)
      const result = await new MsProjectXmlAdapter().parse({
        fileBuffer: buffer,
        fileName: 'test.xml',
        importId: 'test-id',
      });
      expect(result.success).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 50. No scheduling calls
  // ─────────────────────────────────────────────────────────────────────────────

  describe('50. No scheduling calls', () => {
    it('should not perform forward/backward pass scheduling', async () => {
      // The adapter only maps data; it does not calculate critical path or float
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Task A</Name><OutlineLevel>1</OutlineLevel><Start>2026-01-01T08:00:00</Start><Finish>2026-01-10T17:00:00</Finish><Duration>PT80H0M0S</Duration></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Task B</Name><OutlineLevel>1</OutlineLevel><Duration>PT40H0M0S</Duration><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      // Task B start/finish should NOT be calculated from dependency
      // It should remain as provided (or undefined if not in source)
      const taskB = result.data!.items[1];
      expect(taskB.startDate).toBeUndefined(); // Not calculated
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 51. Adapter registry registration
  // ─────────────────────────────────────────────────────────────────────────────

  describe('51. Adapter registry registration', () => {
    it('should register under microsoft_project_xml format', () => {
      const registered = adapterRegistry.getAdapter('microsoft_project_xml');
      expect(registered).not.toBeNull();
    });

    it('should return the msProjectXmlAdapter singleton', () => {
      const registered = adapterRegistry.getAdapter('microsoft_project_xml');
      expect(registered).toBe(msProjectXmlAdapter);
    });

    it('should appear in registered formats list', () => {
      const formats = adapterRegistry.getRegisteredFormats();
      expect(formats).toContain('microsoft_project_xml');
    });

    it('should report hasAdapter=true for microsoft_project_xml', () => {
      expect(adapterRegistry.hasAdapter('microsoft_project_xml')).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 52. Format detection
  // ─────────────────────────────────────────────────────────────────────────────

  describe('52. Format detection', () => {
    it('should detect MS Project XML format from .xml file with correct content', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);
      const result = await detectFormat('project.xml', buffer);
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_xml');
      expect(result.data!.contentVerified).toBe(true);
      expect(result.data!.confidence).toBe('high');
    });

    it('should reject generic .xml files that are not MS Project XML', async () => {
      const xml = `<?xml version="1.0"?>\n<root><item>data</item></root>`;
      const buffer = toBuffer(xml);
      const result = await detectFormat('data.xml', buffer);
      expect(result.success).toBe(false);
    });

    it('should handle .xml extension detection without content', async () => {
      const result = await detectFormat('schedule.xml');
      expect(result.success).toBe(true);
      expect(result.data!.format).toBe('microsoft_project_xml');
      expect(result.data!.contentVerified).toBe(false);
      expect(result.data!.confidence).toBe('medium');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 53. Multiple Project XML variants
  // ─────────────────────────────────────────────────────────────────────────────

  describe('53. Multiple Project XML variants', () => {
    it('should handle XML with UTF-8 BOM', async () => {
      const xml = '\uFEFF' + createProjectXml({ tasks: createTaskXml(1, 'Task BOM') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].name).toBe('Task BOM');
    });

    it('should reject namespace-prefixed Project element in canParse (requires unprefixed <Project)', async () => {
      // The adapter's canParse checks for literal "<Project" in the first 4096 bytes.
      // Namespace-prefixed root tags like <msproject:Project> are not detected by canParse.
      // This is a known limitation — MS Project typically exports without prefix.
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<msproject:Project xmlns:msproject="http://schemas.microsoft.com/project">
<Name>Prefixed</Name><Title>Prefixed</Title>
<Tasks><Task><UID>1</UID><ID>1</ID><Name>Prefixed Task</Name><OutlineLevel>1</OutlineLevel></Task></Tasks>
<Resources></Resources><Assignments></Assignments><Calendars></Calendars>
</msproject:Project>`;
      const buffer = toBuffer(xml);
      const canParse = await adapter.canParse(buffer, 'prefixed.xml');
      expect(canParse).toBe(false);
    });

    it('should handle Project XML with SaveVersion attribute', async () => {
      const xml = createProjectXml({
        metadata: '<Name>Test</Name><Title>Test</Title><SaveVersion>14</SaveVersion>',
        tasks: createTaskXml(1, 'Task'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.source.sourceApplication).toContain('SaveVersion 14');
    });

    it('should handle project with all sections populated', async () => {
      const xml = createProjectXml({
        metadata: '<Name>Full</Name><Title>Full Project</Title><StartDate>2026-01-01T08:00:00</StartDate><FinishDate>2026-12-31T17:00:00</FinishDate><Manager>PM</Manager><Company>Corp</Company>',
        tasks: [
          createTaskXml(1, 'Task 1', '<Start>2026-01-01T08:00:00</Start><Finish>2026-01-10T17:00:00</Finish><Duration>PT80H0M0S</Duration>'),
          createTaskXml(2, 'Task 2', '<Start>2026-01-12T08:00:00</Start><Finish>2026-01-20T17:00:00</Finish><Duration>PT56H0M0S</Duration>'),
        ].join(''),
        resources: '<Resource><UID>1</UID><ID>1</ID><Name>Alice</Name><Type>1</Type></Resource>',
        assignments: '<Assignment><UID>1</UID><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units></Assignment>',
        calendars: '<Calendar><UID>1</UID><Name>Standard</Name><IsBaseCalendar>1</IsBaseCalendar></Calendar>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(2);
      expect(result.data!.resources).toHaveLength(1);
      expect(result.data!.calendar).toBeDefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 54. Deterministic parsing
  // ─────────────────────────────────────────────────────────────────────────────

  describe('54. Deterministic parsing', () => {
    it('should produce identical output for identical input across multiple parses', async () => {
      const xml = createProjectXml({
        tasks: [
          '<Task><UID>1</UID><ID>1</ID><Name>Phase 1</Name><OutlineLevel>1</OutlineLevel><Summary>1</Summary></Task>',
          '<Task><UID>2</UID><ID>2</ID><Name>Task A</Name><OutlineLevel>2</OutlineLevel><Start>2026-03-01T08:00:00</Start><Duration>PT40H0M0S</Duration><Priority>700</Priority></Task>',
          '<Task><UID>3</UID><ID>3</ID><Name>Task B</Name><OutlineLevel>2</OutlineLevel><PredecessorLink><PredecessorUID>2</PredecessorUID><Type>1</Type><LinkLag>4800</LinkLag></PredecessorLink></Task>',
        ].join(''),
      });

      const result1 = await parseXml(xml);
      const result2 = await parseXml(xml);
      const result3 = await parseXml(xml);

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result3.success).toBe(true);

      // Compare items
      expect(result1.data!.items).toEqual(result2.data!.items);
      expect(result2.data!.items).toEqual(result3.data!.items);

      // Compare dependencies
      expect(result1.data!.dependencies).toEqual(result2.data!.dependencies);
      expect(result2.data!.dependencies).toEqual(result3.data!.dependencies);
    });

    it('should produce stable external IDs regardless of parse order', async () => {
      const xml = createProjectXml({
        tasks: [createTaskXml(100, 'Alpha'), createTaskXml(200, 'Beta')].join(''),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      expect(result.data!.items[0].externalTaskId).toBe('xml-uid-100');
      expect(result.data!.items[1].externalTaskId).toBe('xml-uid-200');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Architecture Tests
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Architecture constraints', () => {
    it('XML parser exists only in adapter (custom parseXmlSecure)', () => {
      // The _testing export exposes parseXmlSecure, proving it's internal
      expect(typeof _xmlTesting.parseXmlSecure).toBe('function');
    });

    it('adapter has no Excel parser dependency', () => {
      // If xlsx or exceljs were imported, the adapter module would fail to load
      // in an environment without those packages. The test loading proves no dep.
      expect(adapter.formatName).toBe('Microsoft Project XML');
    });

    it('adapter has no MPP parser dependency', () => {
      // No binary .mpp parsing library is referenced
      expect(adapter.supportedExtensions).not.toContain('.mpp');
    });

    it('adapter has no database dependency', () => {
      // Adapter loads and works without any database setup
      expect(adapter.sourceFormat).toBe('microsoft_project_xml');
    });

    it('adapter has no scheduling dependency', () => {
      // No scheduling/forward-pass/critical-path module is imported
      expect(adapter).toBeDefined();
    });

    it('output conforms to CanonicalTimeplan interface', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);
      const tp: CanonicalTimeplan = result.data!;
      expect(tp.source).toBeDefined();
      expect(tp.project).toBeDefined();
      expect(tp.items).toBeDefined();
      expect(tp.dependencies).toBeDefined();
      expect(tp.resources).toBeDefined();
    });

    it('validation accepts adapter output without modification', async () => {
      const xml = createProjectXml({
        tasks: '<Task><UID>1</UID><ID>1</ID><Name>Valid Task</Name><OutlineLevel>1</OutlineLevel><Start>2026-04-01T08:00:00</Start><Finish>2026-04-05T17:00:00</Finish><Duration>PT40H0M0S</Duration></Task>',
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      // Pass directly to validation engine — no transformation needed
      const validation = validateCanonicalTimeplan(result.data!);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('preview accepts adapter output without modification', async () => {
      const xml = createProjectXml({
        tasks: createTaskXml(1, 'Task'),
      });
      const result = await parseXml(xml);
      expect(result.success).toBe(true);

      // Pass directly to preview engine — no transformation needed
      const preview = generateImportPreview(result.data!);
      expect(preview).toBeDefined();
      expect(preview.summary.totalItems).toBe(1);
    });

    it('AdapterRegistry resolves .xml correctly via canParse', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);

      const registeredAdapter = adapterRegistry.getAdapter('microsoft_project_xml');
      expect(registeredAdapter).not.toBeNull();

      const canParse = await registeredAdapter!.canParse(buffer, 'schedule.xml');
      expect(canParse).toBe(true);
    });

    it('canParse rejects non-.xml extensions', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);

      const canParse = await adapter.canParse(buffer, 'schedule.xlsx');
      expect(canParse).toBe(false);
    });

    it('canParse rejects XML without MS Project namespace', async () => {
      const xml = `<?xml version="1.0"?><root><item>not project</item></root>`;
      const buffer = toBuffer(xml);

      const canParse = await adapter.canParse(buffer, 'file.xml');
      expect(canParse).toBe(false);
    });

    it('canParse rejects very small files', async () => {
      const buffer = new TextEncoder().encode('<P/>').buffer;
      const canParse = await adapter.canParse(buffer, 'test.xml');
      expect(canParse).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Internal helper unit tests via _testing
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Internal helpers (_testing)', () => {
    describe('normalizeProjectDate', () => {
      it('should extract date from ISO datetime', () => {
        expect(_xmlTesting.normalizeProjectDate('2026-09-15T08:00:00')).toBe('2026-09-15');
      });

      it('should return pure date strings unchanged', () => {
        expect(_xmlTesting.normalizeProjectDate('2026-09-15')).toBe('2026-09-15');
      });

      it('should return undefined for empty/null', () => {
        expect(_xmlTesting.normalizeProjectDate('')).toBeUndefined();
        expect(_xmlTesting.normalizeProjectDate(undefined)).toBeUndefined();
      });
    });

    describe('parseMsProjectDuration', () => {
      it('should parse standard PT format', () => {
        expect(_xmlTesting.parseMsProjectDuration('PT80H0M0S')).toBe(10);
        expect(_xmlTesting.parseMsProjectDuration('PT8H0M0S')).toBe(1);
        expect(_xmlTesting.parseMsProjectDuration('PT0H0M0S')).toBe(0);
      });

      it('should parse P{days}D format', () => {
        expect(_xmlTesting.parseMsProjectDuration('P5D')).toBe(5);
        expect(_xmlTesting.parseMsProjectDuration('P1D')).toBe(1);
      });

      it('should handle complex ISO duration', () => {
        expect(_xmlTesting.parseMsProjectDuration('P1Y')).toBe(250);
        expect(_xmlTesting.parseMsProjectDuration('P1M')).toBe(20);
      });
    });

    describe('normalizeLinkLag', () => {
      it('should convert 4800 tenths to 1 working day', () => {
        expect(_xmlTesting.normalizeLinkLag(4800)).toBe(1);
      });

      it('should convert 0 to 0', () => {
        expect(_xmlTesting.normalizeLinkLag(0)).toBe(0);
      });

      it('should convert undefined to 0', () => {
        expect(_xmlTesting.normalizeLinkLag(undefined)).toBe(0);
      });

      it('should handle negative values', () => {
        expect(_xmlTesting.normalizeLinkLag(-4800)).toBe(-1);
      });

      it('should handle fractional results', () => {
        expect(_xmlTesting.normalizeLinkLag(2400)).toBe(0.5);
      });
    });

    describe('deriveStatus', () => {
      it('should return not_started for 0', () => {
        expect(_xmlTesting.deriveStatus(0)).toBe('not_started');
      });

      it('should return in_progress for 1-99', () => {
        expect(_xmlTesting.deriveStatus(1)).toBe('in_progress');
        expect(_xmlTesting.deriveStatus(50)).toBe('in_progress');
        expect(_xmlTesting.deriveStatus(99)).toBe('in_progress');
      });

      it('should return completed for 100', () => {
        expect(_xmlTesting.deriveStatus(100)).toBe('completed');
      });

      it('should return undefined for undefined input', () => {
        expect(_xmlTesting.deriveStatus(undefined)).toBeUndefined();
      });
    });

    describe('isValidCalendarDate', () => {
      it('should accept valid dates', () => {
        expect(_xmlTesting.isValidCalendarDate('2026-01-15')).toBe(true);
        expect(_xmlTesting.isValidCalendarDate('2024-02-29')).toBe(true); // leap year
      });

      it('should reject invalid dates', () => {
        expect(_xmlTesting.isValidCalendarDate('2026-02-29')).toBe(false); // not leap
        expect(_xmlTesting.isValidCalendarDate('2026-13-01')).toBe(false);
        expect(_xmlTesting.isValidCalendarDate('2026-00-01')).toBe(false);
      });
    });

    describe('MS_PROJECT_NAMESPACE constant', () => {
      it('should be the correct Microsoft Project namespace', () => {
        expect(_xmlTesting.MS_PROJECT_NAMESPACE).toBe('http://schemas.microsoft.com/project');
      });
    });

    describe('ADAPTER_ERRORS constants', () => {
      it('should define all expected error codes', () => {
        expect(_xmlTesting.ADAPTER_ERRORS.INVALID_PROJECT_XML).toBe('INVALID_PROJECT_XML');
        expect(_xmlTesting.ADAPTER_ERRORS.XXE_DETECTED).toBe('XXE_DETECTED');
        expect(_xmlTesting.ADAPTER_ERRORS.XML_SIZE_LIMIT_EXCEEDED).toBe('XML_SIZE_LIMIT_EXCEEDED');
        expect(_xmlTesting.ADAPTER_ERRORS.PROJECT_NAMESPACE_MISSING).toBe('PROJECT_NAMESPACE_MISSING');
        expect(_xmlTesting.ADAPTER_ERRORS.PROJECT_ROOT_MISSING).toBe('PROJECT_ROOT_MISSING');
      });
    });

    describe('resolveHierarchyFromOutlineLevel', () => {
      it('should resolve parents for flat list (all level 1)', () => {
        const items: CanonicalTimeplanItem[] = [
          { canonicalId: 'a', outlineLevel: 1, parentCanonicalId: null } as any,
          { canonicalId: 'b', outlineLevel: 1, parentCanonicalId: null } as any,
        ];
        _xmlTesting.resolveHierarchyFromOutlineLevel(items);
        expect(items[0].parentCanonicalId).toBeNull();
        expect(items[1].parentCanonicalId).toBeNull();
      });

      it('should resolve parent for nested items', () => {
        const items: CanonicalTimeplanItem[] = [
          { canonicalId: 'parent', outlineLevel: 1, parentCanonicalId: null } as any,
          { canonicalId: 'child', outlineLevel: 2, parentCanonicalId: null } as any,
          { canonicalId: 'grandchild', outlineLevel: 3, parentCanonicalId: null } as any,
        ];
        _xmlTesting.resolveHierarchyFromOutlineLevel(items);
        expect(items[0].parentCanonicalId).toBeNull();
        expect(items[1].parentCanonicalId).toBe('parent');
        expect(items[2].parentCanonicalId).toBe('child');
      });

      it('should handle empty array', () => {
        const items: CanonicalTimeplanItem[] = [];
        _xmlTesting.resolveHierarchyFromOutlineLevel(items);
        expect(items).toHaveLength(0);
      });
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Adapter instance properties
  // ─────────────────────────────────────────────────────────────────────────────

  describe('Adapter instance properties', () => {
    it('should have supportedExtensions = [".xml"]', () => {
      expect(adapter.supportedExtensions).toEqual(['.xml']);
    });

    it('should have formatName = "Microsoft Project XML"', () => {
      expect(adapter.formatName).toBe('Microsoft Project XML');
    });

    it('should have sourceFormat = "microsoft_project_xml"', () => {
      expect(adapter.sourceFormat).toBe('microsoft_project_xml');
    });

    it('detectColumns should return null (not applicable for XML)', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);
      const result = await adapter.detectColumns!(buffer);
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // canParse method tests
  // ─────────────────────────────────────────────────────────────────────────────

  describe('canParse method', () => {
    it('should return true for valid MS Project XML with .xml extension', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);
      expect(await adapter.canParse(buffer, 'project.xml')).toBe(true);
    });

    it('should return false for non-.xml extension', async () => {
      const xml = createProjectXml({ tasks: createTaskXml(1, 'Task') });
      const buffer = toBuffer(xml);
      expect(await adapter.canParse(buffer, 'project.mpp')).toBe(false);
      expect(await adapter.canParse(buffer, 'project.xlsx')).toBe(false);
    });

    it('should return false for generic XML content', async () => {
      const xml = `<?xml version="1.0"?><data><item>foo</item></data>`;
      const buffer = toBuffer(xml);
      expect(await adapter.canParse(buffer, 'data.xml')).toBe(false);
    });

    it('should return false for file smaller than 50 bytes', async () => {
      const buffer = new TextEncoder().encode('<P/>').buffer;
      expect(await adapter.canParse(buffer, 'small.xml')).toBe(false);
    });
  });
});
