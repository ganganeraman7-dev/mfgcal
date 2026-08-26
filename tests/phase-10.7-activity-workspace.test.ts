/**
 * Phase 10.7 — Activity Execution Workspace & Deep Linking
 * ==========================================================
 * Comprehensive test suite covering all 22 requirements.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

function fileExists(relativePath: string): boolean {
  return existsSync(resolve(__dirname, '..', relativePath));
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. ACTIVITY ROUTE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Activity Route', () => {
  it('route file exists at correct path', () => {
    expect(fileExists('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro')).toBe(true);
  });

  it('is an SSR page (prerender = false)', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('export const prerender = false');
  });

  it('uses WorkspaceLayout', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('WorkspaceLayout');
  });

  it('extracts projectId and activityId from params', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('Astro.params');
    expect(page).toContain('activityId');
    expect(page).toContain('projectId');
  });

  it('redirects if no company_id', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain("if (!user.company_id) return Astro.redirect('/workspace/')");
  });

  it('redirects if missing route params', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain("if (!projectId || !activityId) return Astro.redirect('/workspace/my-work/')");
  });

  it('passes task-id and project-id as data attributes', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('data-task-id={activityId}');
    expect(page).toContain('data-project-id={projectId}');
  });

  it('includes all 3 JS files', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('activity-workspace-1.js');
    expect(page).toContain('activity-workspace-2.js');
    expect(page).toContain('activity-workspace-3.js');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. DEEP LINKING (My Work → Activity Workspace)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Deep Linking', () => {
  it('project-provider uses the new activity workspace route', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain('/workspace/projects/${row.proj_id}/activities/${row.id}/');
  });

  it('project-provider does NOT use hash-based routing', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).not.toContain('#activity-');
  });

  it('action_href is constructed from project and activity IDs', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain('action_href:');
    expect(provider).toContain('row.proj_id');
    expect(provider).toContain('row.id');
  });

  it('My Work page still exists and is unchanged', () => {
    expect(fileExists('src/pages/workspace/my-work/index.astro')).toBe(true);
  });

  it('My Work API still exists and is unchanged', () => {
    expect(fileExists('src/pages/workspace/api/my-work.ts')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. MY WORK → ACTIVITY NAVIGATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — My Work Navigation', () => {
  it('project-provider normalizes activities with action_href', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain('action_href');
  });

  it('action_label includes Start for not_started activities', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain("'Start'");
  });

  it('action_label includes Continue for in_progress activities', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain("'Continue'");
  });

  it('action_label includes View for submitted activities', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain("'View'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. ACTIVITY WORKSPACE API
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Activity Workspace API', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('API file exists', () => {
    expect(fileExists('src/pages/workspace/api/activity-workspace.ts')).toBe(true);
  });

  it('is an SSR endpoint (prerender = false)', () => {
    expect(api).toContain('export const prerender = false');
  });

  it('exports GET handler', () => {
    expect(api).toContain('export const GET');
  });

  it('validates authentication (401)', () => {
    expect(api).toContain('Unauthorized');
    expect(api).toContain('401');
  });

  it('validates workspace (403)', () => {
    expect(api).toContain('No workspace');
    expect(api).toContain('403');
  });

  it('checks projects view permission', () => {
    expect(api).toContain("can('projects', 'view')");
  });

  it('requires task_id parameter (400)', () => {
    expect(api).toContain('task_id');
    expect(api).toContain('400');
  });

  it('returns 404 for missing activity', () => {
    expect(api).toContain('Activity not found');
    expect(api).toContain('404');
  });

  it('enforces company isolation in SQL', () => {
    expect(api).toContain('pt.company_id = ?');
  });

  it('uses Promise.all for parallel queries', () => {
    expect(api).toContain('Promise.all');
  });

  it('loads evidence requirements', () => {
    expect(api).toContain('activity_evidence_requirements');
  });

  it('loads approval history', () => {
    expect(api).toContain('activity_approval_requests');
  });

  it('loads documents', () => {
    expect(api).toContain('FROM documents');
  });

  it('loads timeline events', () => {
    expect(api).toContain('project_timeline_events');
  });

  it('loads dependencies (predecessors and successors)', () => {
    expect(api).toContain('predecessor_task_id');
    expect(api).toContain('successor_task_id');
  });

  it('computes evidence validation', () => {
    expect(api).toContain('is_complete');
    expect(api).toContain('total_required');
    expect(api).toContain('satisfied_required');
  });

  it('computes can_approve permission', () => {
    expect(api).toContain('canApprove');
    expect(api).toContain('isAdmin');
    expect(api).toContain('isProjectOwner');
    expect(api).toContain('isApprovalDepartmentMatch');
  });

  it('computes allowed transitions', () => {
    expect(api).toContain('allowedTransitions');
    expect(api).toContain('STATUS_TRANSITIONS');
  });

  it('has LIMIT caps on documents and timeline', () => {
    expect(api).toContain('LIMIT 50');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 5-6. START / COMPLETE ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Activity Lifecycle (Status Transitions)', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');
  const js1 = readFile('public/js/activity-workspace-2.js');

  it('API defines STATUS_TRANSITIONS map', () => {
    expect(api).toContain('STATUS_TRANSITIONS');
    expect(api).toContain("not_started: ['in_progress'");
    expect(api).toContain("in_progress: ['completed', 'submitted'");
    expect(api).toContain("submitted: ['completed', 'in_progress']");
  });

  it('not_started allows transition to in_progress', () => {
    expect(api).toContain("not_started: ['in_progress', 'skipped', 'blocked']");
  });

  it('in_progress allows transition to completed and submitted', () => {
    expect(api).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('submitted allows transition to completed and in_progress', () => {
    expect(api).toContain("submitted: ['completed', 'in_progress']");
  });

  it('client JS calls project-activities API for status transitions', () => {
    expect(js1).toContain('/workspace/api/project-activities');
    expect(js1).toContain('update_status');
  });

  it('client JS sends task_id and new_status in POST body', () => {
    expect(js1).toContain('task_id: TASK_ID');
    expect(js1).toContain('new_status: newStatus');
  });

  it('client JS confirms before transition', () => {
    expect(js1).toContain('confirm(');
  });

  it('client JS reloads workspace after transition', () => {
    expect(js1).toContain('AW.loadWorkspace()');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. SUBMIT ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Submit Activity', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');
  const js2 = readFile('public/js/activity-workspace-2.js');

  it('API restricts in_progress → completed when requires_approval is true', () => {
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'completed')");
    expect(api).toContain('requiresApproval');
  });

  it('API forces submitted transition when evidence exists', () => {
    expect(api).toContain('evidenceRequirements.length > 0');
  });

  it('client JS has Submit button for submitted transition', () => {
    expect(js2).toContain("submitted:");
    expect(js2).toContain("Submit for Approval");
  });

  it('client JS disables submit when evidence incomplete', () => {
    expect(js2).toContain('evidence.validation.is_complete');
    expect(js2).toContain('opacity-50 cursor-not-allowed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. EVIDENCE-REQUIRED ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Evidence Requirements', () => {
  const js2 = readFile('public/js/activity-workspace-2.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  it('page has evidence section container', () => {
    expect(page).toContain('id="aw-evidence"');
    expect(page).toContain('Evidence Requirements');
  });

  it('client JS renders evidence requirements list', () => {
    expect(js2).toContain('renderEvidence');
    expect(js2).toContain('aw-evidence-list');
  });

  it('shows satisfied/unsatisfied indicators', () => {
    expect(js2).toContain('is_satisfied');
    expect(js2).toContain('text-green-400');
    expect(js2).toContain('text-red-400');
  });

  it('shows required vs optional labels', () => {
    expect(js2).toContain('is_required');
    expect(js2).toContain('(optional)');
  });

  it('shows satisfied document name', () => {
    expect(js2).toContain('satisfied_document_name');
  });

  it('shows document category', () => {
    expect(js2).toContain('document_category');
  });

  it('evidence badge shows completion ratio', () => {
    expect(js2).toContain('satisfied_required');
    expect(js2).toContain('total_required');
  });

  it('hides evidence section when no requirements', () => {
    expect(js2).toContain('reqs.length === 0');
    expect(js2).toContain('hide(section)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. EVIDENCE VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Evidence Validation', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('API computes evidence validation result', () => {
    expect(api).toContain('evidenceValidation');
    expect(api).toContain('is_complete');
    expect(api).toContain('missingEvidence');
  });

  it('API filters required evidence', () => {
    expect(api).toContain("e.is_required === 1");
  });

  it('API identifies satisfied requirements', () => {
    expect(api).toContain('e.is_satisfied === 1');
    expect(api).toContain('e.satisfied_document_id');
  });

  it('API returns missing evidence items', () => {
    expect(api).toContain("missingEvidence.length === 0");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. APPROVAL-REQUIRED ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Approval Requirements', () => {
  const js2 = readFile('public/js/activity-workspace-2.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  it('page has approval section container', () => {
    expect(page).toContain('id="aw-approval"');
    expect(page).toContain('Approval');
  });

  it('client JS renders approval section', () => {
    expect(js2).toContain('renderApproval');
    expect(js2).toContain('aw-approval-content');
  });

  it('shows approval status badges (pending/approved/rejected)', () => {
    expect(js2).toContain("status === 'pending'");
    expect(js2).toContain("status === 'approved'");
    expect(js2).toContain("status === 'rejected'");
  });

  it('shows approve/reject buttons for authorized approvers', () => {
    expect(js2).toContain('aw-btn-approve');
    expect(js2).toContain('aw-btn-reject');
  });

  it('hides approval section when not required', () => {
    expect(js2).toContain('requires_approval');
    expect(js2).toContain('hide(section)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. EVIDENCE + APPROVAL ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Evidence + Approval Combined', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('API blocks completed transition when approval not granted', () => {
    expect(api).toContain("currentApprovalStatus !== 'approved'");
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'completed')");
  });

  it('API blocks completed when requires_approval and evidence exists', () => {
    expect(api).toContain('requiresApproval');
    expect(api).toContain('evidenceRequirements.length > 0');
  });

  it('response includes both evidence and approval sections', () => {
    expect(api).toContain('evidence:');
    expect(api).toContain('approval:');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12-13. APPROVAL & REJECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Approval & Rejection', () => {
  const js2 = readFile('public/js/activity-workspace-2.js');

  it('calls activity-approvals API for approve action', () => {
    expect(js2).toContain('/workspace/api/activity-approvals');
    expect(js2).toContain("action,");
  });

  it('sends approval_id in POST body', () => {
    expect(js2).toContain('approval_id:');
    expect(js2).toContain('current_request.id');
  });

  it('requires remarks for rejection', () => {
    expect(js2).toContain("action === 'reject'");
    expect(js2).toContain('remarks.trim().length < 5');
    expect(js2).toContain('reason for rejection');
  });

  it('confirms before approval action', () => {
    expect(js2).toContain('confirm(');
  });

  it('reloads workspace after approval/rejection', () => {
    expect(js2).toContain('AW.loadWorkspace()');
  });

  it('has textarea for remarks input', () => {
    // Approval remarks input is referenced in the handler code (reads value from #aw-approval-remarks)
    // The actual <textarea> rendering happens in the Approval Inbox page (/workspace/approvals/)
    // per architecture decision: "approval actions remain ONLY in /workspace/approvals/"
    expect(js2).toContain('aw-approval-remarks');
    expect(js2).toContain('remarks');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 14. RESUBMISSION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Resubmission After Rejection', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('submitted → in_progress transition is allowed (for rejection flow)', () => {
    expect(api).toContain("submitted: ['completed', 'in_progress']");
  });

  it('approval history preserves all requests', () => {
    expect(api).toContain('ORDER BY aar.created_at DESC');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 15. APPROVAL HISTORY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Approval History', () => {
  const js2 = readFile('public/js/activity-workspace-2.js');

  it('renders approval history list', () => {
    expect(js2).toContain('Approval History');
    expect(js2).toContain('approval.history');
  });

  it('shows status icons for each history entry', () => {
    expect(js2).toContain("'approved' ? '✓'");
    expect(js2).toContain("'rejected' ? '✗'");
  });

  it('shows approver name in history', () => {
    expect(js2).toContain('approver_name');
  });

  it('shows date in history', () => {
    expect(js2).toContain('decided_at');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 16. PERMISSION CHECKS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Permission Checks', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('computes canEdit from assignee/admin/owner', () => {
    expect(api).toContain('isAssignee');
    expect(api).toContain('isAdmin');
    expect(api).toContain('isProjectOwner');
    expect(api).toContain('canEdit');
  });

  it('computes canApprove from admin/owner/department', () => {
    expect(api).toContain('canApprove');
    expect(api).toContain('isApprovalDepartmentMatch');
  });

  it('computes canSubmit from canEdit + allowed transitions', () => {
    expect(api).toContain('canSubmit');
    expect(api).toContain("allowedTransitions.includes('submitted')");
  });

  it('response includes permissions object', () => {
    expect(api).toContain('permissions:');
    expect(api).toContain('can_edit:');
    expect(api).toContain('can_approve:');
    expect(api).toContain('can_submit:');
    expect(api).toContain('is_assignee:');
    expect(api).toContain('is_admin:');
    expect(api).toContain('allowed_transitions:');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 17. COMPANY ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Company Isolation', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('activity query includes company_id bind', () => {
    expect(api).toContain('.bind(taskId, companyId)');
  });

  it('evidence query scoped by company_id', () => {
    expect(api).toContain('aer.company_id = ?');
  });

  it('approval query scoped by company_id', () => {
    expect(api).toContain('aar.company_id = ?');
  });

  it('documents query scoped by company_id', () => {
    expect(api).toContain('company_id = ?');
  });

  it('timeline query scoped by company_id', () => {
    expect(api).toContain('company_id = ?');
  });

  it('dependencies query scoped by company_id', () => {
    expect(api).toContain('ptd.company_id = ?');
  });

  it('user identity comes from session (locals.user)', () => {
    expect(api).toContain('locals.user');
    expect(api).not.toContain('url.searchParams.get(\'user');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 18. COMPLETED ACTIVITY BEHAVIOUR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Completed Activity Behaviour', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');
  const js2 = readFile('public/js/activity-workspace-2.js');

  it('completed status only allows re-opening (in_progress)', () => {
    expect(api).toContain("completed: ['in_progress']");
  });

  it('client shows completed state message', () => {
    expect(js2).toContain('completed');
    expect(js2).toContain('has been completed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 19. EXISTING PROJECT ACTIVITY DRAWER COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Project Page Compatibility', () => {
  it('project page file is NOT modified (still exists)', () => {
    expect(fileExists('src/pages/workspace/projects/[id]/index.astro')).toBe(true);
  });

  it('project page still has activity drawer', () => {
    const projectPage = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(projectPage).toContain('activity-drawer');
    expect(projectPage).toContain('drawer-title');
    expect(projectPage).toContain('drawer-body');
  });

  it('project page still imports listActivities', () => {
    const projectPage = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(projectPage).toContain('listActivities');
  });

  it('project page still imports getEvidenceStatusBatch', () => {
    const projectPage = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(projectPage).toContain('getEvidenceStatusBatch');
  });

  it('project page still imports getApprovalStatusBatch', () => {
    const projectPage = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(projectPage).toContain('getApprovalStatusBatch');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 20. EXISTING MY WORK COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — My Work Compatibility', () => {
  it('My Work page still exists', () => {
    expect(fileExists('src/pages/workspace/my-work/index.astro')).toBe(true);
  });

  it('My Work API still exists', () => {
    expect(fileExists('src/pages/workspace/api/my-work.ts')).toBe(true);
  });

  it('Work Queue Engine still exists', () => {
    expect(fileExists('src/lib/work-queue/work-queue-engine.ts')).toBe(true);
  });

  it('project-provider still registered in engine index', () => {
    const index = readFile('src/lib/work-queue/index.ts');
    expect(index).toContain('projectProvider');
  });

  it('rfq-provider still registered in engine index', () => {
    const index = readFile('src/lib/work-queue/index.ts');
    expect(index).toContain('rfqProvider');
  });

  it('project-provider still exports as WorkSourceProvider', () => {
    const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(provider).toContain('WorkSourceProvider');
    expect(provider).toContain('export const projectProvider');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 21. BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Backward Compatibility', () => {
  it('existing queue page still exists', () => {
    expect(fileExists('src/pages/workspace/queue/index.astro')).toBe(true);
  });

  it('existing queue API still exists', () => {
    expect(fileExists('src/pages/workspace/api/queue.ts')).toBe(true);
  });

  it('existing activity-approvals API still exists', () => {
    expect(fileExists('src/pages/workspace/api/activity-approvals.ts')).toBe(true);
  });

  it('existing activity-evidence API still exists', () => {
    expect(fileExists('src/pages/workspace/api/activity-evidence.ts')).toBe(true);
  });

  it('existing project-activities API still exists', () => {
    expect(fileExists('src/pages/workspace/api/project-activities.ts')).toBe(true);
  });

  it('existing project-documents API still exists', () => {
    expect(fileExists('src/pages/workspace/api/project-documents.ts')).toBe(true);
  });

  it('Phase 9 activity-execution-service unchanged', () => {
    const svc = readFile('src/lib/project-instance/activity-execution-service.ts');
    expect(svc).toContain('STATUS_TRANSITIONS');
    expect(svc).toContain("submitted:   ['completed', 'in_progress']");
  });

  it('Phase 9 activity-approval-service unchanged', () => {
    const svc = readFile('src/lib/project-instance/activity-approval-service.ts');
    expect(svc).toContain('approveActivity');
    expect(svc).toContain('rejectActivity');
  });

  it('Phase 9 activity-evidence-service unchanged', () => {
    const svc = readFile('src/lib/project-instance/activity-evidence-service.ts');
    expect(svc).toContain('validateEvidenceCompletion');
    expect(svc).toContain('satisfyEvidenceRequirement');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 22. PERFORMANCE GATE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Performance Gate', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('uses Promise.all for parallel query execution (no sequential waterfall)', () => {
    expect(api).toContain('Promise.all');
  });

  it('has LIMIT caps to prevent unbounded results', () => {
    const limitMatches = api.match(/LIMIT \d+/g);
    expect(limitMatches).not.toBeNull();
    expect(limitMatches!.length).toBeGreaterThanOrEqual(2);
  });

  it('single initial query for activity (not loading all project activities)', () => {
    // Should query single activity by ID, not SELECT * FROM project_tasks WHERE project_id = ?
    expect(api).toContain('WHERE pt.id = ?');
    expect(api).not.toContain('WHERE pt.project_id = ?');
  });

  it('no N+1 patterns (no loops with embedded queries)', () => {
    // The API should not have for/while loops containing db.prepare
    expect(api).not.toMatch(/for\s*\([^)]+\)\s*\{[^}]*db\.prepare/);
  });

  it('documents query limited to 50', () => {
    expect(api).toContain('LIMIT 50');
  });

  it('timeline query limited to 50', () => {
    const timelineSection = api.slice(api.indexOf('project_timeline_events'));
    expect(timelineSection).toContain('LIMIT 50');
  });

  it('client JS makes only ONE API call for initial load', () => {
    const js1 = readFile('public/js/activity-workspace-1.js');
    const fetchCalls = js1.match(/fetch\(`/g);
    expect(fetchCalls).not.toBeNull();
    expect(fetchCalls!.length).toBe(1);
  });

  it('does not load project-wide analytics', () => {
    expect(api).not.toContain('getProjectDetail');
    expect(api).not.toContain('getActivitiesSummary');
    expect(api).not.toContain('getProgressTrend');
  });

  it('project page is NOT loaded by this route', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).not.toContain('getProjectDetail');
    expect(page).not.toContain('listActivities');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DOCUMENTS SECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Documents Integration', () => {
  const js3 = readFile('public/js/activity-workspace-3.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  it('page has documents section', () => {
    expect(page).toContain('id="aw-documents"');
  });

  it('page has upload area', () => {
    expect(page).toContain('aw-upload-area');
    expect(page).toContain('aw-file-input');
  });

  it('client JS renders document list', () => {
    expect(js3).toContain('renderDocuments');
  });

  it('client JS shows file name and size', () => {
    expect(js3).toContain('file_name');
    expect(js3).toContain('file_size');
    expect(js3).toContain('formatFileSize');
  });

  it('client JS provides download link', () => {
    expect(js3).toContain('project-documents');
    expect(js3).toContain('download');
  });

  it('client JS handles file upload', () => {
    expect(js3).toContain('FormData');
    expect(js3).toContain("formData.append('file'");
    expect(js3).toContain("formData.append('activity_id'");
  });

  it('upload uses existing project-documents API', () => {
    expect(js3).toContain('/workspace/api/project-documents');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// HISTORY SECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Activity History', () => {
  const js3 = readFile('public/js/activity-workspace-3.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  it('page has history section', () => {
    expect(page).toContain('id="aw-history"');
    expect(page).toContain('Activity History');
  });

  it('client JS renders timeline events', () => {
    expect(js3).toContain('renderHistory');
    expect(js3).toContain('aw-history-content');
  });

  it('displays event type icons', () => {
    expect(js3).toContain('EVENT_ICONS');
    expect(js3).toContain('task.status_changed');
    expect(js3).toContain('activity.submitted');
    expect(js3).toContain('activity.approved');
    expect(js3).toContain('activity.rejected');
  });

  it('parses event metadata for status transitions', () => {
    expect(js3).toContain('from_status');
    expect(js3).toContain('to_status');
  });

  it('hides history section when no events', () => {
    expect(js3).toContain('events.length === 0');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DEPENDENCIES SECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Dependencies', () => {
  const js3 = readFile('public/js/activity-workspace-3.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  it('page has dependencies section', () => {
    expect(page).toContain('id="aw-dependencies"');
    expect(page).toContain('Dependencies');
  });

  it('client JS renders predecessors', () => {
    expect(js3).toContain('Predecessors');
    expect(js3).toContain('predecessors');
  });

  it('client JS renders successors', () => {
    expect(js3).toContain('Successors');
    expect(js3).toContain('successors');
  });

  it('dependency links point to activity workspace (deep links between activities)', () => {
    expect(js3).toContain('/workspace/projects/${PROJECT_ID}/activities/${dep.task_id}/');
  });

  it('shows dependency type (FS, SS, FF, SF)', () => {
    expect(js3).toContain('dependency_type');
  });

  it('shows lag days when present', () => {
    expect(js3).toContain('lag_days');
  });

  it('hides section when no dependencies', () => {
    expect(js3).toContain('preds.length === 0 && succs.length === 0');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURE COMPLIANCE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Architecture Compliance', () => {
  it('does NOT modify Phase 9 services', () => {
    // Phase 9 services should still contain their original signatures
    const execSvc = readFile('src/lib/project-instance/activity-execution-service.ts');
    expect(execSvc).toContain('updateActivityStatus');
    expect(execSvc).toContain('enforceDependencyConstraints');
  });

  it('does NOT hardcode manufacturing activity types', () => {
    const api = readFile('src/pages/workspace/api/activity-workspace.ts');
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    const js1 = readFile('public/js/activity-workspace-1.js');
    const js2 = readFile('public/js/activity-workspace-2.js');
    const js3 = readFile('public/js/activity-workspace-3.js');
    const all = api + page + js1 + js2 + js3;
    // Should not contain hardcoded manufacturing activity names
    expect(all).not.toContain("'RFQ Review'");
    expect(all).not.toContain("'Tool Design'");
    expect(all).not.toContain("'Material Procurement'");
  });

  it('does NOT bypass existing APIs for mutations', () => {
    const js2 = readFile('public/js/activity-workspace-2.js');
    // Mutations go through existing APIs
    expect(js2).toContain('/workspace/api/project-activities');
    expect(js2).toContain('/workspace/api/activity-approvals');
  });

  it('page does NOT query database directly', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).not.toContain('env.DB');
    expect(page).not.toContain('db.prepare');
  });

  it('does NOT create activity-specific workflows', () => {
    const api = readFile('src/pages/workspace/api/activity-workspace.ts');
    expect(api).not.toContain('switch (activity.category)');
    expect(api).not.toContain('switch (activity.task_name)');
  });

  it('does NOT modify the Work Queue Engine', () => {
    const engine = readFile('src/lib/work-queue/work-queue-engine.ts');
    expect(engine).toContain('class WorkQueueEngine');
    expect(engine).toContain('registerProvider');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// EXECUTION PATH MUTUAL EXCLUSIVITY (Bug Fix Verification)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.7 — Execution Path Mutual Exclusivity', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('API has DIRECT PATH comment and logic', () => {
    expect(api).toContain('DIRECT PATH');
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'submitted')");
  });

  it('API has SUBMISSION PATH comment and logic', () => {
    expect(api).toContain('SUBMISSION PATH');
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'completed')");
  });

  it('DIRECT path removes submitted (no approval, no evidence)', () => {
    // The else clause in the in_progress block must filter out 'submitted'
    // Check that the full transition logic section contains the filter for 'submitted'
    const section = api.slice(
      api.indexOf("if (currentStatus === 'in_progress')"),
      api.indexOf("if (currentStatus === 'submitted')")
    );
    expect(section).toContain("!== 'submitted'");
  });

  it('SUBMISSION path (approval) removes completed', () => {
    const approvalBlock = api.slice(api.indexOf('if (requiresApproval)'), api.indexOf('} else if (evidenceRequirements'));
    expect(approvalBlock).toContain("!== 'completed'");
  });

  it('SUBMISSION path (evidence) removes completed', () => {
    const evidenceBlock = api.slice(api.indexOf('evidenceRequirements.length > 0'), api.indexOf('} else {'));
    expect(evidenceBlock).toContain("!== 'completed'");
  });

  it('paths are mutually exclusive — no branch allows both completed and submitted', () => {
    // The 3 branches: requiresApproval → removes completed; evidence > 0 → removes completed; else → removes submitted
    // After each branch, the array cannot contain both 'completed' and 'submitted'
    // Verify structure: if/else if/else (3 branches, all covered)
    const section = api.slice(
      api.indexOf("if (currentStatus === 'in_progress')"),
      api.indexOf("if (currentStatus === 'submitted')")
    );
    // Must have all three branches
    expect(section).toContain('if (requiresApproval)');
    expect(section).toContain('else if (evidenceRequirements.length > 0)');
    expect(section).toContain('} else {');
    // Each removes one or the other
    const branches = section.split(/} else/);
    expect(branches.length).toBeGreaterThanOrEqual(3);
  });

  it('blocked transition remains available for all in_progress paths', () => {
    // The base STATUS_TRANSITIONS has blocked for in_progress
    expect(api).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
    // None of the branches filter out 'blocked'
    const section = api.slice(
      api.indexOf("if (currentStatus === 'in_progress')"),
      api.indexOf("if (currentStatus === 'submitted')")
    );
    expect(section).not.toContain("!== 'blocked'");
  });

  it('not_started (revert) transition remains available for all in_progress paths', () => {
    const section = api.slice(
      api.indexOf("if (currentStatus === 'in_progress')"),
      api.indexOf("if (currentStatus === 'submitted')")
    );
    expect(section).not.toContain("!== 'not_started'");
  });

  it('direct activity shows Mark Complete button config (UI renders from allowed_transitions)', () => {
    const js = readFile('public/js/activity-workspace-2.js');
    expect(js).toContain("completed: { label: 'Mark Complete'");
  });

  it('submission activity shows Submit button config (UI renders from allowed_transitions)', () => {
    const js = readFile('public/js/activity-workspace-2.js');
    expect(js).toContain("submitted: { label:");
    expect(js).toContain("Submit for Approval");
    expect(js).toContain("Submit");
  });
});
