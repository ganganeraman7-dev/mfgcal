// FTG Phase-Based Workflow Templates

export interface PhaseActivity {
  sequence: number;
  title: string;
}

export interface Phase {
  number: number;
  name: string;
  activities: PhaseActivity[];
}

export interface WorkflowTemplate {
  name: string;
  ftgType: string;
  phases: Phase[];
}

const TOOL_PHASES: Phase[] = [
  {
    number: 1, name: 'RFQ & PO',
    activities: [
      { sequence: 1, title: 'RFQ Received' },
      { sequence: 2, title: 'Feasibility Review Completed' },
      { sequence: 3, title: 'Technical Clarification Completed' },
      { sequence: 4, title: 'Quotation Submitted' },
      { sequence: 5, title: 'Commercial Approval Received' },
      { sequence: 6, title: 'PO Received' },
    ],
  },
  {
    number: 2, name: 'Design',
    activities: [
      { sequence: 7, title: 'Design Started' },
      { sequence: 8, title: 'Concept Design Submitted' },
      { sequence: 9, title: 'Design Review Completed' },
      { sequence: 10, title: 'Design Approved' },
    ],
  },
  {
    number: 3, name: 'Manufacturing',
    activities: [
      { sequence: 11, title: 'Material Ordered' },
      { sequence: 12, title: 'Material Received' },
      { sequence: 13, title: 'Machining Started' },
      { sequence: 14, title: 'Machining Completed' },
      { sequence: 15, title: 'Assembly Started' },
      { sequence: 16, title: 'Assembly Completed' },
    ],
  },
  {
    number: 4, name: 'Trial & Dispatch',
    activities: [
      { sequence: 17, title: 'Internal Trial Completed' },
      { sequence: 18, title: 'Trial Report Submitted' },
      { sequence: 19, title: 'Customer Trial Completed' },
      { sequence: 20, title: 'Corrections / Rework Completed' },
      { sequence: 21, title: 'Final Inspection Completed' },
      { sequence: 22, title: 'Ready For Dispatch' },
      { sequence: 23, title: 'Dispatched' },
      { sequence: 24, title: 'Delivery Proof Submitted' },
    ],
  },
];

export const TEMPLATES: WorkflowTemplate[] = [
  { name: 'Tool Development', ftgType: 'tool', phases: TOOL_PHASES },
  { name: 'Fixture Development', ftgType: 'fixture', phases: TOOL_PHASES },
  { name: 'Gauge Development', ftgType: 'gauge', phases: TOOL_PHASES },
];

export function getDefaultTemplate(ftgType: string): WorkflowTemplate {
  return TEMPLATES.find(t => t.ftgType === ftgType) || TEMPLATES[0];
}

// Seed activities for an FTG from a template
export async function seedActivitiesFromTemplate(db: D1Database, ftgId: string, template: WorkflowTemplate): Promise<void> {
  const stmts = template.phases.flatMap(phase =>
    phase.activities.map(act =>
      db.prepare(
        `INSERT INTO ftg_activities (id, ftg_id, phase_number, phase_name, sequence, title, status) VALUES (?, ?, ?, ?, ?, ?, 'not_started')`
      ).bind(crypto.randomUUID(), ftgId, phase.number, phase.name, act.sequence, act.title)
    )
  );
  await db.batch(stmts);
}

// Progress calculations
export interface ProgressInfo {
  overall: number;
  phaseProgress: Record<number, number>;
  currentPhase: string;
  currentActivity: string;
  delayDays: number;
}

export function calculateProgress(activities: any[]): ProgressInfo {
  const applicable = activities.filter(a => a.applicable);
  const total = applicable.length;
  const completed = applicable.filter(a => a.status === 'completed').length;
  const overall = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Phase progress
  const phaseProgress: Record<number, number> = {};
  const phases = [...new Set(applicable.map(a => a.phase_number))];
  for (const pn of phases) {
    const pa = applicable.filter(a => a.phase_number === pn);
    const pc = pa.filter(a => a.status === 'completed').length;
    phaseProgress[pn] = pa.length > 0 ? Math.round((pc / pa.length) * 100) : 0;
  }

  // Current activity (first non-completed applicable)
  const current = applicable.find(a => a.status !== 'completed') || applicable[applicable.length - 1];
  const currentPhase = current?.phase_name || '';
  const currentActivity = current?.title || '';

  // Delay days (from overdue plan_end_date of current non-completed activity)
  let delayDays = 0;
  const overdue = applicable.find(a => a.status !== 'completed' && a.plan_end_date && new Date(a.plan_end_date) < new Date());
  if (overdue) {
    delayDays = Math.ceil((Date.now() - new Date(overdue.plan_end_date).getTime()) / 86400000);
  }

  return { overall, phaseProgress, currentPhase, currentActivity, delayDays };
}
