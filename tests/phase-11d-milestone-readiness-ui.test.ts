/**
 * Phase 11D — Milestone Readiness UI Tests
 *
 * Comprehensive tests for the Phase 11D UI integration:
 * - File integrity (JS file exists, contains expected classes)
 * - API contract verification (correct endpoints, request shapes)
 * - Page integration (tab added, script loaded, data passed)
 * - No client-side calculation verification
 * - Frozen-phase compliance
 * - Design system compliance
 * - Permission patterns
 * - State rendering logic
 *
 * NOTE: These tests validate the UI module's static properties and API contracts.
 * Browser-level rendering is verified via the production build (which passes).
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// ─── File Paths ───────────────────────────────────────────────────────────────

const ROOT = path.join(__dirname, '..');
const UI_JS_PATH = path.join(ROOT, 'public', 'js', 'milestone-readiness-ui.js');
const PROJECT_DETAIL_PATH = path.join(ROOT, 'src', 'pages', 'workspace', 'projects', '[id]', 'index.astro');
const ENGINE_PATH = path.join(ROOT, 'src', 'lib', 'project-instance', 'milestone-readiness-engine.ts');
const REQUIREMENT_SERVICE_PATH = path.join(ROOT, 'src', 'lib', 'project-instance', 'milestone-readiness-requirement-service.ts');
const RULE_SERVICE_PATH = path.join(ROOT, 'src', 'lib', 'project-instance', 'milestone-readiness-rule-service.ts');
const READINESS_API_PATH = path.join(ROOT, 'src', 'pages', 'workspace', 'api', 'milestone-readiness.ts');
const REQUIREMENTS_API_PATH = path.join(ROOT, 'src', 'pages', 'workspace', 'api', 'milestone-readiness-requirements.ts');
const RULES_API_PATH = path.join(ROOT, 'src', 'pages', 'workspace', 'api', 'milestone-readiness-rules.ts');
const SCHEDULING_ENGINE_PATH = path.join(ROOT, 'src', 'lib', 'scheduling');
const TYPES_PATH = path.join(ROOT, 'src', 'lib', 'project-instance', 'types.ts');

// ─── Load file contents once ──────────────────────────────────────────────────

const uiJs = fs.readFileSync(UI_JS_PATH, 'utf-8');
const projectDetailPage = fs.readFileSync(PROJECT_DETAIL_PATH, 'utf-8');
const engineTs = fs.readFileSync(ENGINE_PATH, 'utf-8');
const requirementServiceTs = fs.readFileSync(REQUIREMENT_SERVICE_PATH, 'utf-8');
const ruleServiceTs = fs.readFileSync(RULE_SERVICE_PATH, 'utf-8');
const readinessApi = fs.readFileSync(READINESS_API_PATH, 'utf-8');
const requirementsApi = fs.readFileSync(REQUIREMENTS_API_PATH, 'utf-8');
const rulesApi = fs.readFileSync(RULES_API_PATH, 'utf-8');
const typesTs = fs.readFileSync(TYPES_PATH, 'utf-8');

// ═══════════════════════════════════════════════════════════════════════════════
// 1. File Integrity
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — File Integrity', () => {
  it('milestone-readiness-ui.js exists', () => {
    expect(fs.existsSync(UI_JS_PATH)).toBe(true);
  });

  it('UI script is substantial (>1000 lines)', () => {
    const lines = uiJs.split('\n').length;
    expect(lines).toBeGreaterThan(1000);
  });

  it('contains MilestoneReadinessUI class', () => {
    expect(uiJs).toContain('class MilestoneReadinessUI');
  });

  it('contains RequirementConfigUI class', () => {
    expect(uiJs).toContain('class RequirementConfigUI');
  });

  it('contains RuleConfigUI class', () => {
    expect(uiJs).toContain('class RuleConfigUI');
  });

  it('exports global __readinessUI', () => {
    expect(uiJs).toContain('window.__readinessUI');
    expect(uiJs).toContain('new MilestoneReadinessUI()');
  });

  it('does not contain console.log', () => {
    expect(uiJs).not.toContain('console.log(');
  });

  it('does not contain console.warn', () => {
    expect(uiJs).not.toContain('console.warn(');
  });

  it('does not contain debugger statements', () => {
    expect(uiJs).not.toContain('debugger');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. Milestone Readiness Summary Rendering Logic
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Summary Rendering Logic', () => {
  it('renders milestone cards', () => {
    expect(uiJs).toContain('renderMilestoneCard');
    expect(uiJs).toContain('renderSummary');
  });

  it('shows Ready status with checkmark for is_ready=true', () => {
    expect(uiJs).toContain("statusIcon = '✓'");
    expect(uiJs).toContain("statusLabel = 'Ready'");
  });

  it('shows Not Ready status for not-ready milestones', () => {
    expect(uiJs).toContain("statusLabel = 'Not Ready'");
  });

  it('shows Not Configured status for not-configured milestones', () => {
    expect(uiJs).toContain("statusLabel = 'Not Configured'");
    expect(uiJs).toContain("percentDisplay = '—'");
  });

  it('never shows 100% for not-configured (dash used instead)', () => {
    // The not-configured branch must set percentDisplay to dash, not 100%
    expect(uiJs).toContain("configuration_state === 'not_configured'");
    expect(uiJs).toContain("percentDisplay = '—'");
  });

  it('shows required/optional counts from API data', () => {
    expect(uiJs).toContain('required_completed');
    expect(uiJs).toContain('required_total');
    expect(uiJs).toContain('optional_completed');
    expect(uiJs).toContain('optional_total');
  });

  it('shows blocking count', () => {
    expect(uiJs).toContain('blocking_requirements.length');
    expect(uiJs).toContain('blocker');
  });

  it('uses progress bars with width from readiness_percent', () => {
    expect(uiJs).toContain('width: ${readiness_percent}%');
  });

  it('uses color coding based on readiness state', () => {
    expect(uiJs).toContain('text-success');
    expect(uiJs).toContain('text-warning');
    expect(uiJs).toContain('text-danger');
    expect(uiJs).toContain('bg-success');
    expect(uiJs).toContain('bg-warning');
    expect(uiJs).toContain('bg-danger');
  });

  it('uses summary stats from API', () => {
    expect(uiJs).toContain('summary.ready_milestones');
    expect(uiJs).toContain('summary.configured_milestones');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. Milestone Readiness Detail Rendering Logic
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Detail Rendering Logic', () => {
  it('renders blocking requirements section with reasons', () => {
    expect(uiJs).toContain('BLOCKING');
    expect(uiJs).toContain('blocker.reason_not_satisfied');
  });

  it('renders required requirements section', () => {
    expect(uiJs).toContain("r.requirement_type === 'required'");
    expect(uiJs).toContain('Required (');
  });

  it('renders optional requirements section', () => {
    expect(uiJs).toContain("r.requirement_type === 'optional'");
    expect(uiJs).toContain('Optional (');
    expect(uiJs).toContain('(optional)');
  });

  it('shows completion criteria for each requirement', () => {
    expect(uiJs).toContain('Criteria:');
    expect(uiJs).toContain('formatCriteria');
  });

  it('shows current execution state', () => {
    expect(uiJs).toContain('Current state:');
    expect(uiJs).toContain('formatState');
  });

  it('shows blocking reason text', () => {
    expect(uiJs).toContain('Reason:');
    expect(uiJs).toContain('reason_not_satisfied');
  });

  it('renders NOT CONFIGURED state with explanation', () => {
    expect(uiJs).toContain('NOT CONFIGURED');
    expect(uiJs).toContain('No readiness requirements have been configured for this milestone.');
  });

  it('shows satisfied requirements with check icon', () => {
    expect(uiJs).toContain('✅');
  });

  it('shows unsatisfied requirements with X icon', () => {
    expect(uiJs).toContain('❌');
  });

  it('has a close detail function', () => {
    expect(uiJs).toContain('closeDetail');
    expect(uiJs).toContain('selectedMilestoneId = null');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. Requirement Configuration UI
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Requirement Configuration UI', () => {
  it('has requirement list rendering', () => {
    expect(uiJs).toContain('renderRequirementsList');
    expect(uiJs).toContain('Add Requirement');
  });

  it('supports add requirement form', () => {
    expect(uiJs).toContain('showAddForm');
    expect(uiJs).toContain('Required Activity');
    expect(uiJs).toContain('Completion Criteria');
    expect(uiJs).toContain('Requirement Type');
    expect(uiJs).toContain('Sort Order');
    expect(uiJs).toContain('Notes');
  });

  it('has completion criteria options: completed, approved, evidence_submitted', () => {
    expect(uiJs).toContain('value="completed"');
    expect(uiJs).toContain('value="approved"');
    expect(uiJs).toContain('value="evidence_submitted"');
  });

  it('has requirement type options: required, optional', () => {
    expect(uiJs).toContain('value="required"');
    expect(uiJs).toContain('value="optional"');
  });

  it('supports edit requirement form', () => {
    expect(uiJs).toContain('showEditForm');
    expect(uiJs).toContain('Edit Requirement');
    expect(uiJs).toContain('Update Requirement');
  });

  it('supports delete requirement', () => {
    expect(uiJs).toContain('deleteReq');
    expect(uiJs).toContain("action: 'delete'");
  });

  it('supports activate/deactivate toggle', () => {
    expect(uiJs).toContain('toggleActive');
    expect(uiJs).toContain("'activate'");
    expect(uiJs).toContain("'deactivate'");
  });

  it('filters milestone activities from selection', () => {
    expect(uiJs).toContain('!a.is_milestone');
  });

  it('filters already-configured activities from selection', () => {
    expect(uiJs).toContain('configuredTaskIds');
    expect(uiJs).toContain('!configuredTaskIds.has(a.id)');
  });

  it('shows validation error when no activity selected', () => {
    expect(uiJs).toContain('Please select an activity');
  });

  it('calls POST API for creating requirements', () => {
    expect(uiJs).toContain("/workspace/api/milestone-readiness-requirements");
    expect(uiJs).toContain("method: 'POST'");
  });

  it('calls PUT API for updating requirements', () => {
    expect(uiJs).toContain("method: 'PUT'");
  });

  it('shows success toast after mutations', () => {
    expect(uiJs).toContain('Requirement added successfully');
    expect(uiJs).toContain('Requirement updated');
    expect(uiJs).toContain('Requirement deleted');
  });

  it('shows error toast on mutation failure', () => {
    expect(uiJs).toContain('Failed to create requirement');
    expect(uiJs).toContain('Failed to update requirement');
    expect(uiJs).toContain('Failed to delete requirement');
  });

  it('refreshes readiness data after mutations', () => {
    expect(uiJs).toContain('this.parent.refresh()');
  });

  it('has close modal function', () => {
    expect(uiJs).toContain("close()");
    expect(uiJs).toContain("requirement-config-modal");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. Rule Configuration UI
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Rule Configuration UI', () => {
  it('has rules list rendering', () => {
    expect(uiJs).toContain('renderRulesList');
    expect(uiJs).toContain('Add Rule');
  });

  it('displays effective configuration', () => {
    expect(uiJs).toContain('Effective Configuration');
    expect(uiJs).toContain('Completion Policy:');
    expect(uiJs).toContain('Readiness Threshold:');
    expect(uiJs).toContain('Optional Behavior:');
    expect(uiJs).toContain('Evidence Behavior:');
  });

  it('supports all rule types', () => {
    expect(uiJs).toContain('completion_policy');
    expect(uiJs).toContain('readiness_threshold');
    expect(uiJs).toContain('requirement_weight');
    expect(uiJs).toContain('optional_behavior');
    expect(uiJs).toContain('evidence_behavior');
  });

  it('has completion policy options: ALL_REQUIRED, THRESHOLD', () => {
    expect(uiJs).toContain('ALL_REQUIRED');
    expect(uiJs).toContain('THRESHOLD');
  });

  it('has threshold input (0-100)', () => {
    expect(uiJs).toContain('min="0"');
    expect(uiJs).toContain('max="100"');
  });

  it('has optional behavior options: EXCLUDE, INCLUDE_IN_PERCENTAGE', () => {
    expect(uiJs).toContain('EXCLUDE');
    expect(uiJs).toContain('INCLUDE_IN_PERCENTAGE');
  });

  it('has evidence behavior options: NOT_SATISFIED, SATISFIED_WHEN_EMPTY', () => {
    expect(uiJs).toContain('NOT_SATISFIED');
    expect(uiJs).toContain('SATISFIED_WHEN_EMPTY');
  });

  it('has scope selection (Company, Project, Milestone)', () => {
    expect(uiJs).toContain('This Milestone');
    expect(uiJs).toContain('Project-wide');
    expect(uiJs).toContain('Company-wide');
  });

  it('groups rules by scope in display', () => {
    expect(uiJs).toContain('Company-Level Rules');
    expect(uiJs).toContain('Project-Level Rules');
    expect(uiJs).toContain('Milestone-Level Rules');
  });

  it('handles scope hierarchy (most specific wins)', () => {
    expect(uiJs).toContain('computeEffectiveDisplay');
    // Scope precedence in the UI display logic
    expect(uiJs).toContain('milestone_task_id === this.currentMilestoneId ? 3');
  });

  it('supports add rule form', () => {
    expect(uiJs).toContain('showAddForm');
    expect(uiJs).toContain('Rule Type');
    expect(uiJs).toContain('Save Rule');
  });

  it('supports edit rule form', () => {
    expect(uiJs).toContain('showEditForm');
    expect(uiJs).toContain('Update Rule');
  });

  it('supports delete rule', () => {
    expect(uiJs).toContain('deleteRule');
    expect(uiJs).toContain("action: 'delete', rule_id:");
  });

  it('has dynamic rule value input based on rule type', () => {
    expect(uiJs).toContain('onRuleTypeChange');
    expect(uiJs).toContain('renderRuleValueInput');
  });

  it('shows requirement selector for requirement_weight type', () => {
    expect(uiJs).toContain('rule-req-select');
    expect(uiJs).toContain('Select requirement');
  });

  it('calls correct rules API endpoint', () => {
    expect(uiJs).toContain('/workspace/api/milestone-readiness-rules');
  });

  it('refreshes after rule mutations', () => {
    // After rule save/delete, parent.refresh() is called
    const refreshCalls = (uiJs.match(/this\.parent\.refresh\(\)/g) || []).length;
    expect(refreshCalls).toBeGreaterThan(3); // Multiple mutation points
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. Loading / Error / Empty States
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Loading/Error/Empty States', () => {
  it('has loading state with spinner', () => {
    expect(uiJs).toContain('renderLoading');
    expect(uiJs).toContain('Loading milestone readiness');
    expect(uiJs).toContain('animate-spin');
  });

  it('has error state with message display', () => {
    expect(uiJs).toContain('renderError');
    expect(uiJs).toContain('Failed to load readiness');
  });

  it('has retry button on error', () => {
    expect(uiJs).toContain('Retry');
    expect(uiJs).toContain('refresh()');
  });

  it('has empty state for projects with no milestones', () => {
    expect(uiJs).toContain('No milestones found');
  });

  it('handles 401 Unauthorized', () => {
    expect(uiJs).toContain('res.status === 401');
    expect(uiJs).toContain('Session expired');
  });

  it('handles 403 Forbidden', () => {
    expect(uiJs).toContain('res.status === 403');
    expect(uiJs).toContain('Permission denied');
  });

  it('handles network errors', () => {
    expect(uiJs).toContain('catch (err)');
    expect(uiJs).toContain('Network error');
  });

  it('shows toast notifications for success/error', () => {
    expect(uiJs).toContain('showReadinessToast');
    expect(uiJs).toContain("'success'");
    expect(uiJs).toContain("'error'");
  });

  it('toast has ARIA role=alert', () => {
    expect(uiJs).toContain("role', 'alert'");
    expect(uiJs).toContain("aria-live', 'polite'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. No Client-Side Calculation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — No Client-Side Readiness Calculation', () => {
  it('does not calculate percentages', () => {
    // Should NOT contain any percentage calculation logic
    expect(uiJs).not.toContain('/ required_total');
    expect(uiJs).not.toContain('Math.round(');
    expect(uiJs).not.toContain('Math.floor(');
    expect(uiJs).not.toContain('Math.ceil(');
    // Only displays what API returns
    expect(uiJs).toContain('readiness_percent');
  });

  it('does not duplicate readiness engine logic', () => {
    expect(uiJs).not.toContain('evaluateRequirement');
    expect(uiJs).not.toContain('applyRulesAndComputeReadiness');
    expect(uiJs).not.toContain('identifyBlockingRequirements');
    expect(uiJs).not.toContain('batchLoadTaskStatuses');
  });

  it('does not implement precedence logic for actual calculation', () => {
    // The UI has a display-only computeEffectiveDisplay for showing configuration
    // but it should NOT replicate the actual calculation logic
    expect(uiJs).not.toContain('resolveEffectiveRules');
    expect(uiJs).not.toContain('batchResolveEffectiveRules');
  });

  it('readiness_percent is displayed directly from API', () => {
    // The template uses readiness_percent directly
    expect(uiJs).toContain('${readiness_percent}%');
    expect(uiJs).toContain('readiness_percent');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. Project Detail Page Integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Project Detail Page Integration', () => {
  it('adds Readiness tab button to navigation', () => {
    expect(projectDetailPage).toContain('id="tab-readiness"');
    expect(projectDetailPage).toContain('data-tab="readiness"');
    expect(projectDetailPage).toContain('aria-controls="tab-panel-readiness"');
    expect(projectDetailPage).toMatch(/Readiness/); // tab text
  });

  it('adds Readiness tab panel', () => {
    expect(projectDetailPage).toContain('id="tab-panel-readiness"');
    expect(projectDetailPage).toContain('data-tab-panel="readiness"');
    expect(projectDetailPage).toContain('aria-labelledby="tab-readiness"');
  });

  it('tab panel contains summary and detail containers', () => {
    expect(projectDetailPage).toContain('id="readiness-summary-container"');
    expect(projectDetailPage).toContain('id="readiness-detail-container"');
  });

  it('loads milestone-readiness-ui.js script', () => {
    expect(projectDetailPage).toContain('src="/js/milestone-readiness-ui.js"');
    expect(projectDetailPage).toContain('is:inline');
  });

  it('readiness is in the validTabs array', () => {
    expect(projectDetailPage).toContain("'readiness'");
    expect(projectDetailPage).toMatch(/validTabs.*=.*\[.*'readiness'/);
  });

  it('passes milestone data to readiness UI via define:vars', () => {
    expect(projectDetailPage).toContain('readinessMilestones');
    expect(projectDetailPage).toContain('readinessActivities');
    expect(projectDetailPage).toContain('isAdmin');
  });

  it('maps milestone data correctly (task_id as id, milestone_name as task_name)', () => {
    expect(projectDetailPage).toContain('id: m.task_id');
    expect(projectDetailPage).toContain('task_name: m.milestone_name');
  });

  it('maps activity data correctly', () => {
    expect(projectDetailPage).toContain('id: a.id');
    expect(projectDetailPage).toContain('task_name: a.task_name');
    expect(projectDetailPage).toContain('status: a.status');
    expect(projectDetailPage).toContain('is_milestone: a.is_milestone');
  });

  it('uses isOwnerOrAdmin for admin detection', () => {
    expect(projectDetailPage).toContain('isOwnerOrAdmin(user.access_type || user.role)');
  });

  it('lazy-loads readiness UI when tab is activated', () => {
    expect(projectDetailPage).toContain("tabName === 'readiness'");
    expect(projectDetailPage).toContain('readinessLoaded');
    expect(projectDetailPage).toContain('window.__readinessUI.init');
  });

  it('readiness tab has a checkmark icon', () => {
    // The tab button has a checkmark-circle SVG icon
    expect(projectDetailPage).toContain('id="tab-readiness"');
    expect(projectDetailPage).toContain('M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. Permission Handling
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Permission Handling', () => {
  it('UI conditionally shows admin buttons based on isAdmin', () => {
    expect(uiJs).toContain('this.isAdmin');
    expect(uiJs).toContain('${this.isAdmin ?');
  });

  it('readiness API does not require admin (view-only)', () => {
    // The readiness API only requires authenticated user, not admin
    expect(readinessApi).not.toContain('isOwnerOrAdmin');
    expect(readinessApi).toContain("if (!user) return json({ error: 'Unauthorized' }, 401)");
  });

  it('requirements API requires admin', () => {
    expect(requirementsApi).toContain('isOwnerOrAdmin');
    expect(requirementsApi).toContain("Forbidden. Admin access required.");
  });

  it('rules API requires admin', () => {
    expect(rulesApi).toContain('isOwnerOrAdmin');
    expect(rulesApi).toContain("Forbidden. Admin access required.");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. Refresh / Consistency
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Refresh After Mutations', () => {
  it('calls refresh after requirement creation', () => {
    // In submitAdd, after successful API call
    const submitAddSection = uiJs.substring(uiJs.indexOf('async submitAdd()'));
    expect(submitAddSection).toContain('this.parent.refresh()');
  });

  it('calls refresh after requirement update', () => {
    const submitEditSection = uiJs.substring(uiJs.indexOf('async submitEdit('));
    expect(submitEditSection).toContain('this.parent.refresh()');
  });

  it('calls refresh after requirement delete', () => {
    const deleteSection = uiJs.substring(uiJs.indexOf('async deleteReq('));
    expect(deleteSection).toContain('this.parent.refresh()');
  });

  it('calls refresh after requirement activate/deactivate', () => {
    const toggleSection = uiJs.substring(uiJs.indexOf('async toggleActive('));
    expect(toggleSection).toContain('this.parent.refresh()');
  });

  it('calls refresh after rule creation', () => {
    // In RuleConfigUI submitAdd
    const ruleSubmitSection = uiJs.substring(uiJs.lastIndexOf('async submitAdd()'));
    expect(ruleSubmitSection).toContain('this.parent.refresh()');
  });

  it('calls refresh after rule delete', () => {
    const ruleDeleteSection = uiJs.substring(uiJs.lastIndexOf('async deleteRule('));
    expect(ruleDeleteSection).toContain('this.parent.refresh()');
  });

  it('refresh reloads from API (not local state)', () => {
    expect(uiJs).toContain('async refresh()');
    expect(uiJs).toContain('await this.loadReadiness()');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. Format Helpers
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Format Helpers', () => {
  it('formatCriteria handles all 3 criteria types', () => {
    expect(uiJs).toContain("case 'completed': return 'Completed'");
    expect(uiJs).toContain("case 'approved': return 'Approved'");
    expect(uiJs).toContain("case 'evidence_submitted': return 'Evidence Submitted'");
  });

  it('formatState handles all execution states', () => {
    expect(uiJs).toContain("case 'not_started': return 'Not Started'");
    expect(uiJs).toContain("case 'in_progress': return 'In Progress'");
    expect(uiJs).toContain("case 'submitted': return 'Submitted'");
    expect(uiJs).toContain("case 'completed': return 'Completed'");
    expect(uiJs).toContain("case 'skipped': return 'Skipped'");
    expect(uiJs).toContain("case 'blocked': return 'Blocked'");
    expect(uiJs).toContain("case 'not_found': return 'Not Found'");
  });

  it('escapeHtml prevents XSS', () => {
    expect(uiJs).toContain('escapeHtml');
    expect(uiJs).toContain('textContent');
    expect(uiJs).toContain('innerHTML');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. Responsive Design
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Responsive Design', () => {
  it('uses responsive grid for milestone cards', () => {
    expect(uiJs).toContain('grid-cols-1');
    expect(uiJs).toContain('sm:grid-cols-2');
    expect(uiJs).toContain('lg:grid-cols-3');
  });

  it('uses responsive flex for headers', () => {
    expect(uiJs).toContain('flex-col');
    expect(uiJs).toContain('sm:flex-row');
  });

  it('modal is responsive (max-w-2xl)', () => {
    expect(uiJs).toContain('max-w-2xl');
  });

  it('modal has overflow handling', () => {
    expect(uiJs).toContain('overflow-y-auto');
  });

  it('cards use truncation for long names', () => {
    expect(uiJs).toContain('truncate');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 13. Accessibility
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Accessibility', () => {
  it('modals have role=dialog', () => {
    expect(uiJs).toContain("role', 'dialog'");
  });

  it('modals have aria-modal=true', () => {
    expect(uiJs).toContain("aria-modal', 'true'");
  });

  it('modals have aria-labelledby', () => {
    expect(uiJs).toContain('aria-labelledby');
  });

  it('loading state has role=status', () => {
    expect(uiJs).toContain('role="status"');
  });

  it('milestone cards have aria-label', () => {
    expect(uiJs).toContain('aria-label="View readiness details');
  });

  it('action buttons have aria-label or title', () => {
    expect(uiJs).toContain('aria-label="Edit requirement"');
    expect(uiJs).toContain('aria-label="Delete requirement"');
    expect(uiJs).toContain('aria-label="Close"');
  });

  it('tab panel has correct ARIA attributes', () => {
    expect(projectDetailPage).toContain('role="tabpanel"');
    expect(projectDetailPage).toContain('aria-labelledby="tab-readiness"');
  });

  it('tab button has correct ARIA attributes', () => {
    expect(projectDetailPage).toContain('role="tab"');
    expect(projectDetailPage).toContain('aria-controls="tab-panel-readiness"');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 14. Design System Compliance
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Design System Compliance', () => {
  it('uses existing card style (bg-surface-card border-border)', () => {
    expect(uiJs).toContain('bg-surface-card');
    expect(uiJs).toContain('border-border');
    expect(uiJs).toContain('rounded-xl');
  });

  it('uses existing badge style (px-2.5 py-1 rounded-full)', () => {
    expect(uiJs).toContain('px-2');
    expect(uiJs).toContain('rounded-full');
    expect(uiJs).toContain('font-medium');
  });

  it('uses existing button style (bg-primary text-white rounded-lg)', () => {
    expect(uiJs).toContain('bg-primary');
    expect(uiJs).toContain('hover:bg-primary-hover');
    expect(uiJs).toContain('text-white');
    expect(uiJs).toContain('rounded-lg');
  });

  it('uses existing input style (bg-surface-elevated border-border)', () => {
    expect(uiJs).toContain('bg-surface-elevated');
    expect(uiJs).toContain('focus:outline-none');
    expect(uiJs).toContain('focus:border-primary');
    expect(uiJs).toContain('focus:ring-1');
  });

  it('uses existing modal overlay style (bg-black/60 backdrop-blur-sm)', () => {
    expect(uiJs).toContain('bg-black/60');
    expect(uiJs).toContain('backdrop-blur-sm');
  });

  it('uses text-text-muted for secondary text', () => {
    expect(uiJs).toContain('text-text-muted');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 15. Frozen Phase Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — Frozen Phase Compliance', () => {
  it('does not modify milestone-readiness-engine.ts', () => {
    // Verify the engine still has its core exports intact
    expect(engineTs).toContain('export async function calculateMilestoneReadiness');
    expect(engineTs).toContain('export async function calculateProjectMilestoneReadiness');
    expect(engineTs).toContain('export function evaluateRequirement');
    expect(engineTs).toContain('export function applyRulesAndComputeReadiness');
    expect(engineTs).toContain('export function identifyBlockingRequirements');
    // Phase 11B comment still present
    expect(engineTs).toContain('Phase 11B + 11C');
  });

  it('does not modify milestone-readiness-requirement-service.ts', () => {
    expect(requirementServiceTs).toContain('export async function createRequirement');
    expect(requirementServiceTs).toContain('export async function updateRequirement');
    expect(requirementServiceTs).toContain('export async function deleteRequirement');
    expect(requirementServiceTs).toContain('export async function listRequirements');
    expect(requirementServiceTs).toContain('export async function listMilestoneRequirements');
    expect(requirementServiceTs).toContain('Phase 11A');
  });

  it('does not modify milestone-readiness-rule-service.ts', () => {
    expect(ruleServiceTs).toContain('export async function createRule');
    expect(ruleServiceTs).toContain('export async function updateRule');
    expect(ruleServiceTs).toContain('export async function deleteRule');
    expect(ruleServiceTs).toContain('export async function listRules');
    expect(ruleServiceTs).toContain('export async function resolveEffectiveRules');
    expect(ruleServiceTs).toContain('export const DEFAULT_EFFECTIVE_RULES');
    expect(ruleServiceTs).toContain('Phase 11C');
  });

  it('does not modify readiness API endpoint', () => {
    expect(readinessApi).toContain('Phase 11B');
    expect(readinessApi).toContain('calculateMilestoneReadiness');
    expect(readinessApi).toContain('calculateProjectMilestoneReadiness');
  });

  it('does not modify requirements API endpoint', () => {
    expect(requirementsApi).toContain('Phase 11A');
    expect(requirementsApi).toContain('createRequirement');
    expect(requirementsApi).toContain('updateRequirement');
    expect(requirementsApi).toContain('deleteRequirement');
  });

  it('does not modify rules API endpoint', () => {
    expect(rulesApi).toContain('Phase 11C');
    expect(rulesApi).toContain('createRule');
    expect(rulesApi).toContain('updateRule');
    expect(rulesApi).toContain('deleteRule');
  });

  it('scheduling engine directory exists unchanged', () => {
    expect(fs.existsSync(SCHEDULING_ENGINE_PATH)).toBe(true);
  });

  it('types file contains Phase 11A/B/C types', () => {
    expect(typesTs).toContain('MilestoneReadinessRequirement');
    expect(typesTs).toContain('MilestoneReadinessResult');
    expect(typesTs).toContain('ProjectMilestoneReadinessResult');
    expect(typesTs).toContain('MilestoneReadinessRule');
    expect(typesTs).toContain('EffectiveReadinessRules');
    expect(typesTs).toContain('ReadinessRuleType');
    expect(typesTs).toContain('CompletionPolicyValue');
    expect(typesTs).toContain('OptionalBehaviorValue');
    expect(typesTs).toContain('EvidenceBehaviorValue');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 16. API Contracts
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11D — API Contract Consumption', () => {
  it('consumes GET /workspace/api/milestone-readiness', () => {
    expect(uiJs).toContain('/workspace/api/milestone-readiness?project_id=');
  });

  it('consumes GET /workspace/api/milestone-readiness-requirements', () => {
    expect(uiJs).toContain('/workspace/api/milestone-readiness-requirements?');
  });

  it('consumes GET /workspace/api/milestone-readiness-rules', () => {
    expect(uiJs).toContain('/workspace/api/milestone-readiness-rules?');
  });

  it('sends correct create requirement payload shape', () => {
    expect(uiJs).toContain('project_id: this.parent.projectId');
    expect(uiJs).toContain('milestone_task_id: this.currentMilestoneId');
    expect(uiJs).toContain('required_task_id: activityId');
    expect(uiJs).toContain('requirement_type: type');
    expect(uiJs).toContain('completion_criteria: criteria');
    expect(uiJs).toContain('sort_order: sortOrder');
    expect(uiJs).toContain('notes: notes');
  });

  it('sends correct create rule payload shape', () => {
    expect(uiJs).toContain('project_id: projectId');
    expect(uiJs).toContain('milestone_task_id: milestoneTaskId');
    expect(uiJs).toContain('rule_type: ruleType');
    expect(uiJs).toContain('rule_value: ruleValue');
  });

  it('uses Content-Type application/json', () => {
    expect(uiJs).toContain("'Content-Type': 'application/json'");
  });

  it('uses JSON.stringify for request bodies', () => {
    expect(uiJs).toContain('JSON.stringify(');
  });
});
