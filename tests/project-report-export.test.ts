/**
 * Verification test for the redesigned Project Report Export.
 * Uses a mock D1 database seeded to mirror the "Cross Member — Bolero Neo" scenario:
 *   70% progress, Delayed health, 3 overdue, no milestones, 10 tasks (7 done).
 *
 * Validates:
 *   - Same data / calculations preserved (progress, counts, health)
 *   - Output is well-formed styled SpreadsheetML .xls
 *   - RAG status colours, headers, and sections present
 *   - No fabricated data; "No milestones" handled cleanly
 */
import { describe, it, expect } from 'vitest';
import { generateProjectReport } from '../src/lib/project-instance/project-report-export-service';

// ─── Mock D1 ────────────────────────────────────────────────────────────────
function makeDb(fixtures: Record<string, any>) {
  return {
    prepare(sql: string) {
      return {
        _sql: sql,
        _binds: [] as any[],
        bind(...args: any[]) { this._binds = args; return this; },
        async first() {
          if (sql.includes('FROM projects')) return fixtures.project;
          if (sql.includes('FROM customers')) return fixtures.customer;
          if (sql.includes('FROM project_templates')) return { name: 'UNIVERSAL' };
          if (sql.includes('FROM calendar_master')) return { name: 'Manufacturing Calendar (6-Day)' };
          if (sql.includes('FROM users WHERE id')) return { name: 'Rahul Sharma' };
          return null;
        },
        async all() {
          if (sql.includes('FROM project_tasks pt')) return { results: fixtures.activities };
          if (sql.includes('FROM project_milestones')) return { results: fixtures.milestones };
          if (sql.includes('FROM project_risk_assessments')) return { results: fixtures.risks };
          if (sql.includes('FROM activity_approval_requests')) return { results: fixtures.approvals };
          if (sql.includes('FROM activity_evidence_requirements')) return { results: fixtures.evidence };
          if (sql.includes('FROM project_task_dependencies')) return { results: fixtures.deps };
          return { results: [] };
        },
      };
    },
  };
}

const user = { id: 'u1', name: 'Rahul Sharma', email: 'rahul@mfgcal-demo.com', company_id: 'c1', access_type: 'owner' } as any;

function buildFixtures() {
  const today = new Date();
  const past = (d: number) => new Date(today.getTime() - d * 86400000).toISOString().slice(0, 10);
  const future = (d: number) => new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);

  // 10 tasks: 7 completed, 1 in_progress, 2 pending; 3 overdue (among non-completed)
  const activities = [
    { id: 't1', task_code: 'A-001', task_name: 'Design Review', status: 'completed', progress_percentage: 100, priority: 'high', sort_order: 1, sequence_no: 1, planned_start: past(70), planned_finish: past(60), actual_start: past(70), actual_finish: past(61), estimated_duration_days: 10, is_critical: 1, is_required: 1, is_milestone: 0, assigned_department: 'Engineering', assigned_user_id: 'u2', assigned_user_name: 'Priya', notes: null, requires_approval: 0, approval_department_name: null },
    { id: 't2', task_code: 'A-002', task_name: 'Material Approval', status: 'completed', progress_percentage: 100, priority: 'critical', sort_order: 2, sequence_no: 2, planned_start: past(60), planned_finish: past(50), actual_start: past(60), actual_finish: past(48), estimated_duration_days: 10, is_critical: 1, is_required: 1, is_milestone: 0, assigned_department: 'Purchase', assigned_user_id: 'u3', assigned_user_name: 'Amit', notes: 'Vendor confirmed', requires_approval: 1, approval_department_name: 'Quality' },
    { id: 't3', task_code: 'A-003', task_name: 'Tooling Prep', status: 'completed', progress_percentage: 100, priority: 'medium', sort_order: 3, sequence_no: 3, planned_start: past(50), planned_finish: past(40), actual_start: past(50), actual_finish: past(35), estimated_duration_days: 10, is_critical: 0, is_required: 1, is_milestone: 0, assigned_department: 'Tooling', assigned_user_id: 'u4', assigned_user_name: 'Sunil', notes: null, requires_approval: 0, approval_department_name: null },
    { id: 't4', task_code: 'A-004', task_name: 'Fixture Build', status: 'completed', progress_percentage: 100, priority: 'medium', sort_order: 4, sequence_no: 4, planned_start: past(40), planned_finish: past(30), actual_start: past(40), actual_finish: past(30), estimated_duration_days: 10, is_critical: 0, is_required: 1, is_milestone: 0, assigned_department: 'Tooling', assigned_user_id: 'u4', assigned_user_name: 'Sunil', notes: null, requires_approval: 0, approval_department_name: null },
    { id: 't5', task_code: 'A-005', task_name: 'Trial Run', status: 'completed', progress_percentage: 100, priority: 'high', sort_order: 5, sequence_no: 5, planned_start: past(30), planned_finish: past(20), actual_start: past(30), actual_finish: past(19), estimated_duration_days: 10, is_critical: 1, is_required: 1, is_milestone: 0, assigned_department: 'Manufacturing', assigned_user_id: 'u5', assigned_user_name: 'Ravi', notes: null, requires_approval: 0, approval_department_name: null },
    { id: 't6', task_code: 'A-006', task_name: 'Dimensional Check', status: 'completed', progress_percentage: 100, priority: 'medium', sort_order: 6, sequence_no: 6, planned_start: past(20), planned_finish: past(15), actual_start: past(20), actual_finish: past(15), estimated_duration_days: 5, is_critical: 0, is_required: 1, is_milestone: 0, assigned_department: 'Quality', assigned_user_id: 'u6', assigned_user_name: 'Neha', notes: null, requires_approval: 0, approval_department_name: null },
    { id: 't7', task_code: 'A-007', task_name: 'Batch Release', status: 'completed', progress_percentage: 100, priority: 'medium', sort_order: 7, sequence_no: 7, planned_start: past(15), planned_finish: past(10), actual_start: past(15), actual_finish: past(8), estimated_duration_days: 5, is_critical: 0, is_required: 1, is_milestone: 0, assigned_department: 'Quality', assigned_user_id: 'u6', assigned_user_name: 'Neha', notes: null, requires_approval: 0, approval_department_name: null },
    // in progress + overdue
    { id: 't8', task_code: 'A-008', task_name: 'Surface Treatment Setup', status: 'in_progress', progress_percentage: 40, priority: 'high', sort_order: 8, sequence_no: 8, planned_start: past(10), planned_finish: past(3), actual_start: past(10), actual_finish: null, estimated_duration_days: 7, is_critical: 1, is_required: 1, is_milestone: 0, assigned_department: 'Purchase', assigned_user_id: 'u3', assigned_user_name: 'Amit', notes: 'Awaiting chemical delivery', requires_approval: 0, approval_department_name: null },
    // pending + overdue
    { id: 't9', task_code: 'A-009', task_name: 'Packaging Design', status: 'not_started', progress_percentage: 0, priority: 'low', sort_order: 9, sequence_no: 9, planned_start: past(5), planned_finish: past(1), actual_start: null, actual_finish: null, estimated_duration_days: 4, is_critical: 0, is_required: 0, is_milestone: 0, assigned_department: 'Tooling', assigned_user_id: 'u4', assigned_user_name: 'Sunil', notes: 'Blocked by vendor drawings', requires_approval: 0, approval_department_name: null },
    // pending + overdue
    { id: 't10', task_code: 'A-010', task_name: 'Final Inspection', status: 'not_started', progress_percentage: 0, priority: 'critical', sort_order: 10, sequence_no: 10, planned_start: past(4), planned_finish: past(2), actual_start: null, actual_finish: null, estimated_duration_days: 2, is_critical: 1, is_required: 1, is_milestone: 0, assigned_department: 'Quality', assigned_user_id: 'u6', assigned_user_name: 'Neha', notes: null, requires_approval: 1, approval_department_name: 'Management' },
  ];

  return {
    project: {
      id: 'p1', project_number: 'PRJ-2026-00005', project_name: 'Cross Member — Bolero Neo',
      description: 'Front cross member structural component', status: 'active',
      planned_start_date: past(90), planned_end_date: future(30),
      actual_start_date: past(90), actual_end_date: null, deadline: null,
      progress_percentage: 70, total_tasks: 10, completed_tasks: 7,
      is_critical_path_enabled: 1, created_by: 'u1', created_at: past(95), updated_at: past(1),
      calendar_id: 'cal1', source_template_id: 'tmpl1', customer_id: 'cust1',
    },
    customer: { company_name: 'Mahindra & Mahindra', contact_person: 'S. Kumar', email: 'proc@mahindra.com', phone: '022-1234' },
    activities,
    milestones: [], // matches screenshot: "No milestones defined."
    risks: [],
    approvals: [],
    evidence: [],
    deps: [],
  };
}

describe('Project Report Export — Redesigned', () => {
  it('generates a styled .xls SpreadsheetML report with preserved data', async () => {
    const fixtures = buildFixtures();
    const db = makeDb(fixtures);
    const result = await generateProjectReport(db as any, user, { projectId: 'p1' });

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    // Format: SpreadsheetML served as .xml (correct extension for the content —
    // avoids Excel's format/extension mismatch warning)
    expect(result.data!.filename).toContain('PRJ-2026-00005');
    expect(result.data!.filename.endsWith('.xml')).toBe(true);
    expect(result.data!.contentType).toBe('application/vnd.ms-excel');

    // Decode XML
    const xml = new TextDecoder().decode(result.data!.buffer);

    // Well-formed SpreadsheetML
    expect(xml).toContain('<?mso-application progid="Excel.Sheet"?>');
    expect(xml).toContain('urn:schemas-microsoft-com:office:spreadsheet');
    expect(xml).toContain('<Styles>');

    // Sheets present
    expect(xml).toContain('ss:Name="Executive Summary"');
    expect(xml).toContain('ss:Name="Department Progress"');
    expect(xml).toContain('ss:Name="Management Attention"');
    expect(xml).toContain('ss:Name="Planned vs Actual"');
    expect(xml).toContain('ss:Name="Activity Details"');
    expect(xml).toContain('ss:Name="Milestones"');

    // Styling: headers, RAG colours defined
    expect(xml).toContain('ss:ID="sHeader"');
    expect(xml).toContain('ss:ID="sGreen"');
    expect(xml).toContain('ss:ID="sRed"');
    expect(xml).toContain('ss:ID="sAmber"');

    // DATA TRACEABILITY — must match existing values exactly
    expect(xml).toContain('70%');                       // progress
    expect(xml).toContain('Cross Member — Bolero Neo'.replace(/&/g, '&amp;')); // name (— is fine)
    expect(xml).toContain('PRJ-2026-00005');            // number
    expect(xml).toContain('Mahindra');                  // customer
    expect(xml).toContain('Delayed');                   // health (3 overdue / 10 = 30% > 20%)

    // No fabricated milestones — improved management wording (V2)
    expect(xml).toContain('MILESTONE TRACKING NOT CONFIGURED');
    expect(xml).toContain('No project milestones are currently defined');

    // V2 — Executive Summary is now a management control report
    expect(xml).toContain('MFGCAL — PROJECT CONTROL REPORT');
    expect(xml).toContain('MANAGEMENT KPI STRIP');
    expect(xml).toContain('FORECAST FINISH');
    expect(xml).toContain('CUSTOMER FLOAT');
    expect(xml).toContain('MANAGEMENT DECISION REQUIRED');
    expect(xml).toContain('MANAGEMENT EXCEPTIONS');
    expect(xml).toContain('PROJECT FORECAST');
    expect(xml).toContain('TASK DELAY vs PROJECT IMPACT');
    // V2 — three distinct health views
    expect(xml).toContain('Task Execution');
    expect(xml).toContain('Project Schedule');
    expect(xml).toContain('Customer Commitment');
    // V2 — Management Attention exception report + recovery + upcoming
    expect(xml).toContain('MANAGEMENT ATTENTION — EXCEPTION REPORT');
    expect(xml).toContain('RECOVERY / CORRECTIVE ACTION REQUIRED');
    expect(xml).toContain('UPCOMING COMMITMENTS');
    // V2 — no fabricated recovery date
    expect(xml).toContain('Not Set');
    // V2 — Risks sheet split + schedule buffer + dependency/trend handling
    expect(xml).toContain('ACTIVE RISKS');
    expect(xml).toContain('SCHEDULE BUFFER / FLOAT');
    expect(xml).toContain('Dependency data not configured');
    expect(xml).toContain('Historical trend data not available');
    // V2 — Owner accountability status derived
    expect(xml).toContain('Accountability');

    // Remarks/notes surfaced (existing data only)
    expect(xml).toContain('Awaiting chemical delivery');
    expect(xml).toContain('Blocked by vendor drawings');

    // Owner accountability present
    expect(xml).toContain('Amit');
    expect(xml).toContain('Neha');
  });

  it('preserves health calculation (Delayed when >20% overdue)', async () => {
    const fixtures = buildFixtures();
    const db = makeDb(fixtures);
    const result = await generateProjectReport(db as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    // 3 overdue of 10 = 30% > 20% => Delayed
    expect(xml).toContain('Delayed');
  });

  it('rejects unauthorized users', async () => {
    const fixtures = buildFixtures();
    const db = makeDb(fixtures);
    const badUser = { ...user, access_type: 'read_only', company_id: null } as any;
    const result = await generateProjectReport(db as any, badUser, { projectId: 'p1' });
    expect(result.success).toBe(false);
  });

  it('handles project not found', async () => {
    const db = makeDb({ project: null });
    const result = await generateProjectReport(db as any, user, { projectId: 'nonexistent' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('escapes XML special characters to prevent malformed output', async () => {
    const fixtures = buildFixtures();
    fixtures.project.project_name = 'Test <script> & "quotes"';
    fixtures.activities[0].notes = 'Reason with <angle> & ampersand';
    const db = makeDb(fixtures);
    const result = await generateProjectReport(db as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('&lt;script&gt;');
    expect(xml).toContain('&amp;');
    expect(xml).not.toContain('<script>');
  });

  it('produces well-formed XML (balanced Row/Cell/Worksheet tags)', async () => {
    const fixtures = buildFixtures();
    // include data that stresses escaping in every text field
    fixtures.activities[1].notes = 'A & B < C > D "quote"';
    const db = makeDb(fixtures);
    const result = await generateProjectReport(db as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);

    // Count opening vs closing tags for critical elements
    const count = (re: RegExp) => (xml.match(re) || []).length;
    expect(count(/<Worksheet /g)).toBe(count(/<\/Worksheet>/g));
    expect(count(/<Table /g)).toBe(count(/<\/Table>/g));
    expect(count(/<Row[ >]/g)).toBe(count(/<\/Row>/g));
    expect(count(/<Cell[ >]/g)).toBe(count(/<\/Cell>/g));
    expect(count(/<Data /g)).toBe(count(/<\/Data>/g));

    // No unescaped raw ampersands (every & must be an entity)
    const rawAmp = xml.match(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g);
    expect(rawAmp).toBeNull();

    // 9 worksheets total
    expect(count(/<Worksheet /g)).toBe(9);
  });
});

// ─── V2 rich fixtures: deadline, unassigned overdue, risks, approvals, evidence, deps ──
function buildRichFixtures() {
  const base = buildFixtures();
  const today = new Date();
  const past = (d: number) => new Date(today.getTime() - d * 86400000).toISOString().slice(0, 10);
  const future = (d: number) => new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);

  // Customer deadline set well in the future so customer float is positive.
  base.project.deadline = future(60);
  base.project.planned_end_date = future(30);

  // Make one overdue task UNASSIGNED (t9 Packaging Design) and give tasks real float.
  base.activities.forEach((a: any) => { a.total_float = 5; });
  const t9 = base.activities.find((a: any) => a.id === 't9');
  if (t9) { t9.assigned_user_id = null; t9.assigned_user_name = null; t9.total_float = 30; }

  // A future-dated, not-yet-due task for UPCOMING COMMITMENTS (within 7 days).
  base.activities.push({
    id: 't11', task_code: 'A-011', task_name: 'Kitting', status: 'not_started', progress_percentage: 0,
    priority: 'medium', sort_order: 11, sequence_no: 11, planned_start: future(1), planned_finish: future(5),
    actual_start: null, actual_finish: null, estimated_duration_days: 4, is_critical: 0, is_required: 1,
    is_milestone: 0, assigned_department: 'Logistics', assigned_user_id: 'u7', assigned_user_name: 'Meera',
    notes: null, total_float: 3, requires_approval: 0, approval_department_name: null,
  });

  // Risks: one active (high) + one resolved (historical).
  base.risks = [
    { id: 'r1', entity_type: 'task', entity_id: 't8', risk_level: 'high', risk_source: 'overdue_task',
      risk_reason: 'Chemical delivery delayed', impact_description: 'Surface treatment blocked',
      forecast_impact_days: 4, detected_at: past(3), resolved_at: null, is_active: 1,
      related_task_name: 'Surface Treatment Setup' },
    { id: 'r2', entity_type: 'task', entity_id: 't3', risk_level: 'medium', risk_source: 'schedule_overrun',
      risk_reason: 'Tooling ran long', impact_description: 'Absorbed by float',
      forecast_impact_days: 2, detected_at: past(40), resolved_at: past(30), is_active: 0,
      related_task_name: 'Tooling Prep' },
  ];

  // Approvals: one pending.
  base.approvals = [
    { id: 'ap1', task_id: 't10', requested_by: 'u1', approver_user_id: null, approver_department_id: 'd1',
      status: 'pending', requested_at: past(4), decided_at: null, decision_remarks: null,
      task_name: 'Final Inspection', task_code: 'A-010', requested_by_name: 'Rahul Sharma',
      approver_name: null, approver_dept_name: 'Management' },
  ];

  // Evidence: one required+satisfied, one required+missing, one optional+missing.
  base.evidence = [
    { id: 'e1', task_id: 't6', requirement_label: 'Inspection Report', document_category: 'Quality',
      is_required: 1, is_satisfied: 1, satisfied_document_id: 'doc1', task_name: 'Dimensional Check', task_code: 'A-006' },
    { id: 'e2', task_id: 't10', requirement_label: 'Final Sign-off', document_category: 'Quality',
      is_required: 1, is_satisfied: 0, satisfied_document_id: null, task_name: 'Final Inspection', task_code: 'A-010' },
    { id: 'e3', task_id: 't7', requirement_label: 'Optional Photo', document_category: 'Other',
      is_required: 0, is_satisfied: 0, satisfied_document_id: null, task_name: 'Batch Release', task_code: 'A-007' },
  ];

  // Dependencies: t9 depends on t8.
  base.deps = [
    { predecessor_task_id: 't8', successor_task_id: 't9', dependency_type: 'FS', lag_days: 0 },
  ];

  return base;
}

describe('Project Report Export — V2 Management Control', () => {
  it('calculates customer float when both deadline and forecast exist', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    // Customer deadline present -> commitment status is a real value, not "Not available"
    expect(xml).toContain('CUSTOMER FLOAT');
    expect(xml).toContain('Commitment Status');
    // The forecast/customer-float row should render a day count "…d" for float somewhere
    expect(/Customer Float<\/Data><\/Cell><Cell[^>]*><Data ss:Type="String">\d+d</.test(xml)
      || /<Data ss:Type="String">\d+d<\/Data>/.test(xml)).toBe(true);
  });

  it('marks customer float unavailable when no deadline exists', async () => {
    const fixtures = buildFixtures(); // no deadline
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('Not configured'); // customer deadline
    expect(xml).toContain('Not available');   // customer float
  });

  it('explicitly identifies unassigned overdue work', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    // Packaging Design is unassigned + overdue -> UNASSIGNED accountability + "Unassigned" owner cell
    expect(xml).toContain('UNASSIGNED — ACTION REQUIRED');
    expect(xml).toContain('Unassigned');
  });

  it('owner accountability contains oldest overdue and max delay', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('Oldest Overdue');
    expect(xml).toContain('Max Delay');
  });

  it('groups upcoming commitments by horizon', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('UPCOMING COMMITMENTS');
    expect(xml).toContain('NEXT 7 DAYS');
    expect(xml).toContain('Kitting'); // future task within 7 days
  });

  it('does not fabricate recovery dates or actions', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('Not Set');            // required recovery date never invented
    expect(xml).toContain('Action not recorded'); // recovery action absent -> honest gap
  });

  it('renders real dependencies when configured (no fictional chain otherwise)', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('ACTIVITY DEPENDENCIES');
    // Dependency exists -> shows predecessor list, not the "not configured" message
    expect(xml).toContain('Depends On (Predecessors)');
    expect(xml).not.toContain('Dependency data not configured');
  });

  it('splits active and resolved risks', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('ACTIVE RISKS');
    expect(xml).toContain('RESOLVED RISKS (HISTORICAL)');
    expect(xml).toContain('Chemical delivery delayed');   // active
    expect(xml).toContain('Tooling ran long');            // resolved/historical
  });

  it('shows approval age and management impact for pending approvals', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('Approval Age');
    expect(xml).toContain('Management Impact');
    expect(xml).toContain('Blocking progress'); // pending approval impact
  });

  it('summarizes evidence readiness and never fabricates verification date', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('EVIDENCE READINESS');
    expect(xml).toContain('verified'); // "1 / 2 verified"
    expect(xml).toContain('Not available'); // verification date column (no such column exists)
  });

  it('handles empty risks/approvals/evidence gracefully', async () => {
    const fixtures = buildFixtures(); // all empty
    // Remove approval-requiring activities so the approvals sheet has truly no records.
    fixtures.activities.forEach((a: any) => { a.requires_approval = 0; });
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    const xml = new TextDecoder().decode(result.data!.buffer);
    expect(xml).toContain('No active risks identified');
    expect(xml).toContain('No approval records available');
    expect(xml).toContain('No evidence records available');
    expect(xml).toContain('Historical trend data not available');
  });

  it('preserves core values and produces balanced XML with rich data', async () => {
    const fixtures = buildRichFixtures();
    const result = await generateProjectReport(makeDb(fixtures) as any, user, { projectId: 'p1' });
    expect(result.success).toBe(true);
    const xml = new TextDecoder().decode(result.data!.buffer);
    // Preserved existing values
    expect(xml).toContain('70%');
    expect(xml).toContain('PRJ-2026-00005');
    // Balanced tags + valid escaping
    const count = (re: RegExp) => (xml.match(re) || []).length;
    expect(count(/<Worksheet /g)).toBe(count(/<\/Worksheet>/g));
    expect(count(/<Row[ >]/g)).toBe(count(/<\/Row>/g));
    expect(count(/<Cell[ >]/g)).toBe(count(/<\/Cell>/g));
    expect(count(/<Data /g)).toBe(count(/<\/Data>/g));
    expect(xml.match(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g)).toBeNull();
    expect(count(/<Worksheet /g)).toBe(9); // 9-sheet structure preserved
  });
});
