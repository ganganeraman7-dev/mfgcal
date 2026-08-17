/**
 * Milestone Readiness UI — Phase 11D
 * Client-side JavaScript for milestone readiness display and configuration.
 * Consumes Phase 11A/B/C APIs. No client-side readiness calculation.
 */

// ─── Toast Notification Helper ────────────────────────────────────────────────

function showReadinessToast(message, type = 'success') {
  const existing = document.getElementById('readiness-toast');
  if (existing) existing.remove();

  const colors = {
    success: 'bg-success/10 border-success/30 text-success',
    error: 'bg-danger/10 border-danger/30 text-danger',
    info: 'bg-primary/10 border-primary/30 text-primary',
  };

  const toast = document.createElement('div');
  toast.id = 'readiness-toast';
  toast.className = `fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg border text-sm font-medium shadow-lg transition-all ${colors[type] || colors.info}`;
  toast.textContent = message;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'polite');
  document.body.appendChild(toast);

  setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3500);
}

// ─── API Helper ───────────────────────────────────────────────────────────────

async function readinessApiFetch(url, options = {}) {
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
    if (res.status === 401) {
      showReadinessToast('Session expired. Please log in again.', 'error');
      return { success: false, error: 'Unauthorized' };
    }
    if (res.status === 403) {
      showReadinessToast('Permission denied.', 'error');
      return { success: false, error: 'Forbidden' };
    }
    const data = await res.json();
    if (!res.ok && !data.error) data.error = `Request failed (${res.status})`;
    return data;
  } catch (err) {
    return { success: false, error: 'Network error. Please check your connection.' };
  }
}

// ─── Main Controller ──────────────────────────────────────────────────────────

class MilestoneReadinessUI {
  constructor() {
    this.projectId = null;
    this.milestones = []; // [{id, task_name, status}]
    this.activities = []; // [{id, task_name, status, is_milestone}]
    this.isAdmin = false;
    this.readinessData = null;
    this.selectedMilestoneId = null;
    this.requirementConfig = new RequirementConfigUI(this);
    this.ruleConfig = new RuleConfigUI(this);
  }

  init(config) {
    this.projectId = config.projectId;
    this.milestones = config.milestones || [];
    this.activities = config.activities || [];
    this.isAdmin = config.isAdmin || false;
    this.summaryContainer = document.getElementById('readiness-summary-container');
    this.detailContainer = document.getElementById('readiness-detail-container');
    this.loadReadiness();
  }

  async loadReadiness() {
    if (!this.projectId) return;
    this.renderLoading();

    const result = await readinessApiFetch(`/workspace/api/milestone-readiness?project_id=${this.projectId}`);

    if (!result.success) {
      this.renderError(result.error || 'Failed to load readiness data.');
      return;
    }

    this.readinessData = result.data;
    this.renderSummary();

    if (this.selectedMilestoneId) {
      this.renderDetail(this.selectedMilestoneId);
    }
  }

  async refresh() {
    await this.loadReadiness();
  }

  renderLoading() {
    if (!this.summaryContainer) return;
    this.summaryContainer.innerHTML = `
      <div class="flex items-center justify-center py-12" role="status" aria-label="Loading readiness data">
        <div class="flex items-center gap-3 text-text-muted">
          <svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg>
          <span class="text-sm">Loading milestone readiness...</span>
        </div>
      </div>`;
  }

  renderError(message) {
    if (!this.summaryContainer) return;
    this.summaryContainer.innerHTML = `
      <div class="bg-danger/5 border border-danger/20 rounded-xl p-5 text-center">
        <div class="text-danger text-sm font-medium mb-1">Failed to load readiness</div>
        <p class="text-xs text-text-muted">${this.escapeHtml(message)}</p>
        <button onclick="window.__readinessUI.refresh()" class="mt-3 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors">Retry</button>
      </div>`;
  }

  renderSummary() {
    if (!this.summaryContainer || !this.readinessData) return;
    const { milestones, summary } = this.readinessData;

    if (milestones.length === 0) {
      this.summaryContainer.innerHTML = `
        <div class="bg-surface-card border border-border rounded-xl p-6 text-center">
          <p class="text-text-muted text-sm">No milestones found in this project.</p>
        </div>`;
      return;
    }

    // Build milestone name map
    const nameMap = {};
    this.milestones.forEach(m => { nameMap[m.id] = m.task_name; });

    let html = `
      <div class="space-y-4">
        <!-- Summary Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 class="text-base font-semibold">Milestone Readiness</h3>
            <p class="text-xs text-text-muted mt-0.5">${summary.ready_milestones} of ${summary.configured_milestones} configured milestones ready</p>
          </div>
          <button onclick="window.__readinessUI.refresh()" class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5" aria-label="Refresh readiness data">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            Refresh
          </button>
        </div>

        <!-- Milestone Cards Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">`;

    for (const m of milestones) {
      const name = nameMap[m.milestone_id] || m.milestone_id.slice(0, 8);
      html += this.renderMilestoneCard(m, name);
    }

    html += `</div></div>`;
    this.summaryContainer.innerHTML = html;
  }

  renderMilestoneCard(milestone, name) {
    const { configuration_state, readiness_percent, is_ready, required_total, required_completed, optional_total, optional_completed, blocking_requirements } = milestone;

    let statusIcon, statusLabel, statusClass, percentDisplay;

    if (configuration_state === 'not_configured') {
      statusIcon = '⚪';
      statusLabel = 'Not Configured';
      statusClass = 'text-text-muted bg-surface-elevated/50';
      percentDisplay = '—';
    } else if (is_ready) {
      statusIcon = '✓';
      statusLabel = 'Ready';
      statusClass = 'text-success bg-success/10';
      percentDisplay = `${readiness_percent}%`;
    } else {
      statusIcon = readiness_percent >= 50 ? '⚠' : '🔴';
      statusLabel = 'Not Ready';
      statusClass = readiness_percent >= 50 ? 'text-warning bg-warning/10' : 'text-danger bg-danger/10';
      percentDisplay = `${readiness_percent}%`;
    }

    return `
      <button onclick="window.__readinessUI.showMilestoneDetail('${milestone.milestone_id}')"
        class="bg-surface-card border border-border rounded-xl p-4 text-left hover:border-primary/50 transition-all group w-full"
        aria-label="View readiness details for ${this.escapeHtml(name)}">
        <div class="flex items-start justify-between gap-2">
          <h4 class="text-sm font-medium truncate group-hover:text-primary transition-colors">${this.escapeHtml(name)}</h4>
          <span class="text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${statusClass}">${statusIcon} ${statusLabel}</span>
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold ${configuration_state === 'not_configured' ? 'text-text-muted' : ''}">${percentDisplay}</div>
          ${configuration_state === 'configured' ? `
            <div class="mt-2 h-1.5 bg-surface-elevated rounded-full overflow-hidden">
              <div class="h-full rounded-full transition-all ${is_ready ? 'bg-success' : readiness_percent >= 50 ? 'bg-warning' : 'bg-danger'}" style="width: ${readiness_percent}%"></div>
            </div>
            <div class="mt-2 flex items-center justify-between text-xs text-text-muted">
              <span>Required: ${required_completed}/${required_total}</span>
              ${optional_total > 0 ? `<span>Optional: ${optional_completed}/${optional_total}</span>` : ''}
            </div>
            ${blocking_requirements.length > 0 ? `<div class="mt-1.5 text-xs text-danger">${blocking_requirements.length} blocker${blocking_requirements.length > 1 ? 's' : ''}</div>` : ''}
          ` : `
            <p class="mt-2 text-xs text-text-muted">No readiness requirements configured.</p>
          `}
        </div>
      </button>`;
  }

  showMilestoneDetail(milestoneId) {
    this.selectedMilestoneId = milestoneId;
    this.renderDetail(milestoneId);
  }

  renderDetail(milestoneId) {
    if (!this.detailContainer || !this.readinessData) return;

    const milestone = this.readinessData.milestones.find(m => m.milestone_id === milestoneId);
    if (!milestone) {
      this.detailContainer.innerHTML = '';
      return;
    }

    const nameMap = {};
    this.milestones.forEach(m => { nameMap[m.id] = m.task_name; });
    const activityNameMap = {};
    this.activities.forEach(a => { activityNameMap[a.id] = a.task_name; });

    const name = nameMap[milestoneId] || milestoneId.slice(0, 8);
    const { configuration_state, readiness_percent, is_ready, required_total, required_completed, optional_total, optional_completed, blocking_requirements, evaluated_requirements } = milestone;

    let html = `
      <div class="bg-surface-card border border-border rounded-xl overflow-hidden mt-4">
        <!-- Detail Header -->
        <div class="p-5 border-b border-border">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div class="flex items-center gap-3">
              <button onclick="window.__readinessUI.closeDetail()" class="p-1.5 rounded-lg hover:bg-surface-elevated transition-colors" aria-label="Close detail view">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"/></svg>
              </button>
              <div>
                <h3 class="text-base font-semibold">${this.escapeHtml(name)} Readiness</h3>
                ${configuration_state === 'configured' ? `<p class="text-sm text-text-muted mt-0.5">${readiness_percent}% — ${required_completed} of ${required_total} required items complete</p>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-2">
              ${this.isAdmin ? `
                <button onclick="window.__readinessUI.showConfig('${milestoneId}')" class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>
                  Configure
                </button>
                <button onclick="window.__readinessUI.showRuleConfig('${milestoneId}')" class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  Rules
                </button>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- Detail Body -->
        <div class="p-5 space-y-5">`;

    if (configuration_state === 'not_configured') {
      html += `
          <div class="text-center py-8">
            <div class="text-3xl mb-3">⚪</div>
            <h4 class="text-sm font-semibold text-text-muted">NOT CONFIGURED</h4>
            <p class="text-xs text-text-muted mt-1.5">No readiness requirements have been configured for this milestone.</p>
            ${this.isAdmin ? `<button onclick="window.__readinessUI.showConfig('${milestoneId}')" class="mt-4 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Configure Requirements</button>` : ''}
          </div>`;
    } else {
      // Blocking requirements section
      if (blocking_requirements.length > 0) {
        html += `
          <div>
            <h4 class="text-sm font-semibold text-danger flex items-center gap-1.5 mb-3">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
              BLOCKING (${blocking_requirements.length})
            </h4>
            <div class="space-y-2">`;
        for (const blocker of blocking_requirements) {
          const taskName = activityNameMap[blocker.required_task_id] || blocker.required_task_id.slice(0, 8);
          html += `
              <div class="bg-danger/5 border border-danger/20 rounded-lg p-3">
                <div class="flex items-start gap-2">
                  <span class="text-danger mt-0.5">❌</span>
                  <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium">${this.escapeHtml(taskName)}</p>
                    <div class="mt-1 text-xs text-text-muted space-y-0.5">
                      <p>Criteria: <span class="font-medium text-text">${this.formatCriteria(blocker.completion_criteria)}</span></p>
                      <p>Current state: <span class="font-medium text-text">${this.formatState(blocker.current_execution_state)}</span></p>
                      <p>Reason: <span class="text-danger">${this.escapeHtml(blocker.reason_not_satisfied)}</span></p>
                    </div>
                  </div>
                </div>
              </div>`;
        }
        html += `</div></div>`;
      }

      // Required requirements section
      const requiredReqs = evaluated_requirements.filter(r => r.requirement_type === 'required');
      if (requiredReqs.length > 0) {
        html += `
          <div>
            <h4 class="text-sm font-semibold mb-3">Required (${required_completed}/${required_total})</h4>
            <div class="space-y-2">`;
        for (const req of requiredReqs) {
          const taskName = activityNameMap[req.required_task_id] || req.required_task_id.slice(0, 8);
          html += this.renderRequirementRow(req, taskName);
        }
        html += `</div></div>`;
      }

      // Optional requirements section
      const optionalReqs = evaluated_requirements.filter(r => r.requirement_type === 'optional');
      if (optionalReqs.length > 0) {
        html += `
          <div>
            <h4 class="text-sm font-semibold mb-3 text-text-muted">Optional (${optional_completed}/${optional_total})</h4>
            <div class="space-y-2">`;
        for (const req of optionalReqs) {
          const taskName = activityNameMap[req.required_task_id] || req.required_task_id.slice(0, 8);
          html += this.renderRequirementRow(req, taskName, true);
        }
        html += `</div></div>`;
      }
    }

    html += `</div></div>`;
    this.detailContainer.innerHTML = html;
    this.detailContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  renderRequirementRow(req, taskName, isOptional = false) {
    const icon = req.is_satisfied ? '✅' : (isOptional ? '○' : '❌');
    const stateClass = req.is_satisfied ? 'text-success' : (isOptional ? 'text-text-muted' : 'text-danger');

    return `
      <div class="flex items-start gap-3 p-2.5 rounded-lg ${req.is_satisfied ? 'bg-success/5' : isOptional ? 'bg-surface-elevated/30' : 'bg-danger/5'}">
        <span class="mt-0.5">${icon}</span>
        <div class="flex-1 min-w-0">
          <p class="text-sm ${req.is_satisfied ? '' : isOptional ? 'text-text-muted' : ''}">${this.escapeHtml(taskName)} ${isOptional ? '<span class="text-xs text-text-muted">(optional)</span>' : ''}</p>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-xs text-text-muted">
            <span>Criteria: ${this.formatCriteria(req.completion_criteria)}</span>
            <span>State: <span class="${stateClass}">${this.formatState(req.current_execution_state)}</span></span>
          </div>
          ${req.reason ? `<p class="text-xs ${isOptional ? 'text-text-muted' : 'text-danger'} mt-0.5">${this.escapeHtml(req.reason)}</p>` : ''}
        </div>
      </div>`;
  }

  closeDetail() {
    this.selectedMilestoneId = null;
    if (this.detailContainer) this.detailContainer.innerHTML = '';
  }

  showConfig(milestoneId) {
    this.requirementConfig.show(milestoneId);
  }

  showRuleConfig(milestoneId) {
    this.ruleConfig.show(milestoneId);
  }

  formatCriteria(criteria) {
    switch (criteria) {
      case 'completed': return 'Completed';
      case 'approved': return 'Approved';
      case 'evidence_submitted': return 'Evidence Submitted';
      default: return criteria;
    }
  }

  formatState(state) {
    switch (state) {
      case 'not_started': return 'Not Started';
      case 'in_progress': return 'In Progress';
      case 'submitted': return 'Submitted';
      case 'completed': return 'Completed';
      case 'skipped': return 'Skipped';
      case 'blocked': return 'Blocked';
      case 'not_found': return 'Not Found';
      default: return state;
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}

// ─── Requirement Configuration UI ────────────────────────────────────────────

class RequirementConfigUI {
  constructor(parent) {
    this.parent = parent;
    this.requirements = [];
    this.currentMilestoneId = null;
  }

  async show(milestoneId) {
    this.currentMilestoneId = milestoneId;
    this.renderModal(milestoneId, true);
    await this.loadRequirements(milestoneId);
  }

  async loadRequirements(milestoneId) {
    const result = await readinessApiFetch(
      `/workspace/api/milestone-readiness-requirements?project_id=${this.parent.projectId}&milestone_task_id=${milestoneId}`
    );

    if (!result.success) {
      this.renderModalError(result.error || 'Failed to load requirements.');
      return;
    }

    this.requirements = result.data.items || [];
    this.renderRequirementsList();
  }

  renderModal(milestoneId, loading = false) {
    const nameMap = {};
    this.parent.milestones.forEach(m => { nameMap[m.id] = m.task_name; });
    const name = nameMap[milestoneId] || 'Milestone';

    // Remove existing modal
    const existing = document.getElementById('requirement-config-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'requirement-config-modal';
    modal.className = 'fixed inset-0 z-50';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'req-config-title');
    modal.innerHTML = `
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="req-config-backdrop"></div>
      <div class="absolute inset-0 flex items-start justify-center p-4 pt-[5vh] overflow-y-auto">
        <div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-2xl relative">
          <div class="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h3 id="req-config-title" class="text-lg font-semibold">Configure Requirements</h3>
              <p class="text-sm text-text-muted mt-0.5">${this.parent.escapeHtml(name)}</p>
            </div>
            <button onclick="window.__readinessUI.requirementConfig.close()" class="p-2 rounded-lg hover:bg-surface-elevated transition-colors" aria-label="Close">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div id="req-config-body" class="p-5">
            ${loading ? '<div class="flex items-center justify-center py-8"><div class="flex items-center gap-3 text-text-muted"><svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg><span class="text-sm">Loading requirements...</span></div></div>' : ''}
          </div>
        </div>
      </div>`;

    document.body.appendChild(modal);
    document.getElementById('req-config-backdrop').addEventListener('click', () => this.close());
  }

  renderModalError(message) {
    const body = document.getElementById('req-config-body');
    if (!body) return;
    body.innerHTML = `
      <div class="bg-danger/5 border border-danger/20 rounded-lg p-4 text-center">
        <p class="text-sm text-danger">${this.parent.escapeHtml(message)}</p>
        <button onclick="window.__readinessUI.requirementConfig.loadRequirements('${this.currentMilestoneId}')" class="mt-2 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors">Retry</button>
      </div>`;
  }

  renderRequirementsList() {
    const body = document.getElementById('req-config-body');
    if (!body) return;

    const activityNameMap = {};
    this.parent.activities.forEach(a => { activityNameMap[a.id] = a.task_name; });

    let html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <p class="text-sm text-text-muted">${this.requirements.length} requirement${this.requirements.length !== 1 ? 's' : ''} configured</p>
          <button onclick="window.__readinessUI.requirementConfig.showAddForm()" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs rounded-lg font-medium transition-colors inline-flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
            Add Requirement
          </button>
        </div>`;

    if (this.requirements.length === 0) {
      html += `
        <div class="text-center py-8 text-text-muted">
          <p class="text-sm">No requirements configured yet.</p>
          <p class="text-xs mt-1">Add requirements to define what must be completed before this milestone is ready.</p>
        </div>`;
    } else {
      html += `<div class="space-y-2">`;
      for (const req of this.requirements) {
        const taskName = activityNameMap[req.required_task_id] || req.required_task_id.slice(0, 8);
        const isActive = req.is_active === 1;
        html += `
          <div class="border border-border rounded-lg p-3 ${!isActive ? 'opacity-50' : ''}">
            <div class="flex items-start justify-between gap-3">
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <p class="text-sm font-medium">${this.parent.escapeHtml(taskName)}</p>
                  <span class="text-xs px-2 py-0.5 rounded-full ${req.requirement_type === 'required' ? 'bg-primary/10 text-primary' : 'bg-surface-elevated text-text-muted'}">${req.requirement_type}</span>
                  ${!isActive ? '<span class="text-xs px-2 py-0.5 rounded-full bg-warning/10 text-warning">Inactive</span>' : ''}
                </div>
                <div class="flex flex-wrap items-center gap-x-3 mt-1 text-xs text-text-muted">
                  <span>Criteria: ${this.parent.formatCriteria(req.completion_criteria)}</span>
                  <span>Order: ${req.sort_order}</span>
                  ${req.notes ? `<span>Note: ${this.parent.escapeHtml(req.notes)}</span>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button onclick="window.__readinessUI.requirementConfig.showEditForm('${req.id}')" class="p-1.5 rounded hover:bg-surface-elevated transition-colors" aria-label="Edit requirement" title="Edit">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                </button>
                <button onclick="window.__readinessUI.requirementConfig.toggleActive('${req.id}', ${isActive ? 'false' : 'true'})" class="p-1.5 rounded hover:bg-surface-elevated transition-colors" aria-label="${isActive ? 'Deactivate' : 'Activate'}" title="${isActive ? 'Deactivate' : 'Activate'}">
                  ${isActive ? '<svg class="w-3.5 h-3.5 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>' : '<svg class="w-3.5 h-3.5 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'}
                </button>
                <button onclick="window.__readinessUI.requirementConfig.deleteReq('${req.id}')" class="p-1.5 rounded hover:bg-surface-elevated transition-colors text-danger" aria-label="Delete requirement" title="Delete">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            </div>
          </div>`;
      }
      html += `</div>`;
    }

    html += `</div>`;
    body.innerHTML = html;
  }

  showAddForm() {
    const body = document.getElementById('req-config-body');
    if (!body) return;

    // Filter out activities that are milestones or already configured
    const configuredTaskIds = new Set(this.requirements.map(r => r.required_task_id));
    const availableActivities = this.parent.activities.filter(a => !a.is_milestone && !configuredTaskIds.has(a.id));

    let activityOptions = availableActivities.map(a =>
      `<option value="${a.id}">${this.parent.escapeHtml(a.task_name)}</option>`
    ).join('');

    if (availableActivities.length === 0) {
      activityOptions = '<option value="" disabled>No available activities</option>';
    }

    body.innerHTML = `
      <div class="space-y-4">
        <h4 class="text-sm font-semibold">Add Requirement</h4>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-activity-select">Required Activity *</label>
          <select id="req-activity-select" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="">Select activity...</option>
            ${activityOptions}
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-criteria-select">Completion Criteria *</label>
          <select id="req-criteria-select" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="completed">Completed</option>
            <option value="approved">Approved</option>
            <option value="evidence_submitted">Evidence Submitted</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-type-select">Requirement Type *</label>
          <select id="req-type-select" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="required">Required</option>
            <option value="optional">Optional</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-sort-order">Sort Order</label>
          <input type="number" id="req-sort-order" value="0" min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-notes">Notes</label>
          <textarea id="req-notes" rows="2" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none" placeholder="Optional notes..."></textarea>
        </div>
        <div id="req-form-error" class="hidden bg-danger/5 border border-danger/20 rounded-lg p-3 text-sm text-danger"></div>
        <div class="flex gap-3">
          <button onclick="window.__readinessUI.requirementConfig.submitAdd()" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Requirement</button>
          <button onclick="window.__readinessUI.requirementConfig.renderRequirementsList()" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button>
        </div>
      </div>`;
  }

  showEditForm(requirementId) {
    const req = this.requirements.find(r => r.id === requirementId);
    if (!req) return;

    const body = document.getElementById('req-config-body');
    if (!body) return;

    const activityNameMap = {};
    this.parent.activities.forEach(a => { activityNameMap[a.id] = a.task_name; });
    const taskName = activityNameMap[req.required_task_id] || req.required_task_id.slice(0, 8);

    body.innerHTML = `
      <div class="space-y-4">
        <h4 class="text-sm font-semibold">Edit Requirement</h4>
        <div class="bg-surface-elevated/50 border border-border rounded-lg p-3">
          <p class="text-sm font-medium">${this.parent.escapeHtml(taskName)}</p>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-edit-criteria">Completion Criteria</label>
          <select id="req-edit-criteria" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="completed" ${req.completion_criteria === 'completed' ? 'selected' : ''}>Completed</option>
            <option value="approved" ${req.completion_criteria === 'approved' ? 'selected' : ''}>Approved</option>
            <option value="evidence_submitted" ${req.completion_criteria === 'evidence_submitted' ? 'selected' : ''}>Evidence Submitted</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-edit-type">Requirement Type</label>
          <select id="req-edit-type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="required" ${req.requirement_type === 'required' ? 'selected' : ''}>Required</option>
            <option value="optional" ${req.requirement_type === 'optional' ? 'selected' : ''}>Optional</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-edit-sort">Sort Order</label>
          <input type="number" id="req-edit-sort" value="${req.sort_order}" min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="req-edit-notes">Notes</label>
          <textarea id="req-edit-notes" rows="2" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none">${this.parent.escapeHtml(req.notes || '')}</textarea>
        </div>
        <div id="req-form-error" class="hidden bg-danger/5 border border-danger/20 rounded-lg p-3 text-sm text-danger"></div>
        <div class="flex gap-3">
          <button onclick="window.__readinessUI.requirementConfig.submitEdit('${req.id}')" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Update Requirement</button>
          <button onclick="window.__readinessUI.requirementConfig.renderRequirementsList()" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button>
        </div>
      </div>`;
  }

  async submitAdd() {
    const activityId = document.getElementById('req-activity-select')?.value;
    const criteria = document.getElementById('req-criteria-select')?.value;
    const type = document.getElementById('req-type-select')?.value;
    const sortOrder = parseInt(document.getElementById('req-sort-order')?.value || '0', 10);
    const notes = document.getElementById('req-notes')?.value?.trim() || null;

    if (!activityId) {
      this.showFormError('Please select an activity.');
      return;
    }

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-requirements', {
      method: 'POST',
      body: JSON.stringify({
        project_id: this.parent.projectId,
        milestone_task_id: this.currentMilestoneId,
        required_task_id: activityId,
        requirement_type: type,
        completion_criteria: criteria,
        sort_order: sortOrder,
        notes: notes,
      }),
    });

    if (!result.success) {
      this.showFormError(result.error || 'Failed to create requirement.');
      return;
    }

    showReadinessToast('Requirement added successfully.', 'success');
    await this.loadRequirements(this.currentMilestoneId);
    this.parent.refresh();
  }

  async submitEdit(requirementId) {
    const criteria = document.getElementById('req-edit-criteria')?.value;
    const type = document.getElementById('req-edit-type')?.value;
    const sortOrder = parseInt(document.getElementById('req-edit-sort')?.value || '0', 10);
    const notes = document.getElementById('req-edit-notes')?.value?.trim() || null;

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-requirements', {
      method: 'PUT',
      body: JSON.stringify({
        id: requirementId,
        requirement_type: type,
        completion_criteria: criteria,
        sort_order: sortOrder,
        notes: notes,
      }),
    });

    if (!result.success) {
      this.showFormError(result.error || 'Failed to update requirement.');
      return;
    }

    showReadinessToast('Requirement updated.', 'success');
    await this.loadRequirements(this.currentMilestoneId);
    this.parent.refresh();
  }

  async toggleActive(requirementId, active) {
    const action = active === 'true' ? 'activate' : 'deactivate';
    const result = await readinessApiFetch('/workspace/api/milestone-readiness-requirements', {
      method: 'POST',
      body: JSON.stringify({ action, requirement_id: requirementId }),
    });

    if (!result.success) {
      showReadinessToast(result.error || `Failed to ${action} requirement.`, 'error');
      return;
    }

    showReadinessToast(`Requirement ${action}d.`, 'success');
    await this.loadRequirements(this.currentMilestoneId);
    this.parent.refresh();
  }

  async deleteReq(requirementId) {
    if (!confirm('Are you sure you want to delete this requirement?')) return;

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-requirements', {
      method: 'POST',
      body: JSON.stringify({ action: 'delete', requirement_id: requirementId }),
    });

    if (!result.success) {
      showReadinessToast(result.error || 'Failed to delete requirement.', 'error');
      return;
    }

    showReadinessToast('Requirement deleted.', 'success');
    await this.loadRequirements(this.currentMilestoneId);
    this.parent.refresh();
  }

  showFormError(message) {
    const el = document.getElementById('req-form-error');
    if (el) {
      el.textContent = message;
      el.classList.remove('hidden');
    }
  }

  close() {
    const modal = document.getElementById('requirement-config-modal');
    if (modal) modal.remove();
  }
}

// ─── Rule Configuration UI ───────────────────────────────────────────────────

class RuleConfigUI {
  constructor(parent) {
    this.parent = parent;
    this.rules = [];
    this.currentMilestoneId = null;
  }

  async show(milestoneId) {
    this.currentMilestoneId = milestoneId;
    this.renderModal(milestoneId, true);
    await this.loadRules(milestoneId);
  }

  async loadRules(milestoneId) {
    // Load rules for this milestone scope (and project/company levels)
    const result = await readinessApiFetch(
      `/workspace/api/milestone-readiness-rules?project_id=${this.parent.projectId}`
    );

    if (!result.success) {
      this.renderModalError(result.error || 'Failed to load rules.');
      return;
    }

    this.rules = result.data.items || [];
    this.renderRulesList();
  }

  renderModal(milestoneId, loading = false) {
    const nameMap = {};
    this.parent.milestones.forEach(m => { nameMap[m.id] = m.task_name; });
    const name = nameMap[milestoneId] || 'Milestone';

    const existing = document.getElementById('rule-config-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'rule-config-modal';
    modal.className = 'fixed inset-0 z-50';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'rule-config-title');
    modal.innerHTML = `
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="rule-config-backdrop"></div>
      <div class="absolute inset-0 flex items-start justify-center p-4 pt-[5vh] overflow-y-auto">
        <div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-2xl relative">
          <div class="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h3 id="rule-config-title" class="text-lg font-semibold">Readiness Rules</h3>
              <p class="text-sm text-text-muted mt-0.5">${this.parent.escapeHtml(name)}</p>
            </div>
            <button onclick="window.__readinessUI.ruleConfig.close()" class="p-2 rounded-lg hover:bg-surface-elevated transition-colors" aria-label="Close">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div id="rule-config-body" class="p-5">
            ${loading ? '<div class="flex items-center justify-center py-8"><div class="flex items-center gap-3 text-text-muted"><svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg><span class="text-sm">Loading rules...</span></div></div>' : ''}
          </div>
        </div>
      </div>`;

    document.body.appendChild(modal);
    document.getElementById('rule-config-backdrop').addEventListener('click', () => this.close());
  }

  renderModalError(message) {
    const body = document.getElementById('rule-config-body');
    if (!body) return;
    body.innerHTML = `
      <div class="bg-danger/5 border border-danger/20 rounded-lg p-4 text-center">
        <p class="text-sm text-danger">${this.parent.escapeHtml(message)}</p>
        <button onclick="window.__readinessUI.ruleConfig.loadRules('${this.currentMilestoneId}')" class="mt-2 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors">Retry</button>
      </div>`;
  }

  renderRulesList() {
    const body = document.getElementById('rule-config-body');
    if (!body) return;

    // Group rules by scope
    const companyRules = this.rules.filter(r => !r.project_id && !r.milestone_task_id);
    const projectRules = this.rules.filter(r => r.project_id && !r.milestone_task_id);
    const milestoneRules = this.rules.filter(r => r.milestone_task_id === this.currentMilestoneId);

    // Effective configuration display
    const effective = this.computeEffectiveDisplay();

    let html = `
      <div class="space-y-5">
        <!-- Effective Configuration -->
        <div class="bg-surface-elevated/50 border border-border rounded-lg p-4">
          <h4 class="text-sm font-semibold mb-2">Effective Configuration</h4>
          <p class="text-xs text-text-muted mb-3">Most specific scope wins: Milestone → Project → Company → Default</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div class="flex justify-between"><span class="text-text-muted">Completion Policy:</span><span class="font-medium">${effective.completion_policy}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Readiness Threshold:</span><span class="font-medium">${effective.readiness_threshold}%</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Optional Behavior:</span><span class="font-medium">${effective.optional_behavior}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Evidence Behavior:</span><span class="font-medium">${effective.evidence_behavior}</span></div>
          </div>
        </div>

        <!-- Add Rule -->
        <div class="flex items-center justify-between">
          <p class="text-sm text-text-muted">${this.rules.length} rule${this.rules.length !== 1 ? 's' : ''} configured</p>
          <button onclick="window.__readinessUI.ruleConfig.showAddForm()" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs rounded-lg font-medium transition-colors inline-flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
            Add Rule
          </button>
        </div>`;

    // Rules by scope
    if (milestoneRules.length > 0) {
      html += this.renderRuleGroup('Milestone-Level Rules', milestoneRules);
    }
    if (projectRules.length > 0) {
      html += this.renderRuleGroup('Project-Level Rules', projectRules);
    }
    if (companyRules.length > 0) {
      html += this.renderRuleGroup('Company-Level Rules', companyRules);
    }
    if (this.rules.length === 0) {
      html += `
        <div class="text-center py-6 text-text-muted">
          <p class="text-sm">No custom rules configured. Using defaults.</p>
          <p class="text-xs mt-1">All required items must be satisfied. Optional items excluded from percentage.</p>
        </div>`;
    }

    html += `</div>`;
    body.innerHTML = html;
  }

  renderRuleGroup(title, rules) {
    let html = `
      <div>
        <h5 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">${title}</h5>
        <div class="space-y-2">`;

    for (const rule of rules) {
      const isActive = rule.is_active === 1;
      html += `
          <div class="border border-border rounded-lg p-3 ${!isActive ? 'opacity-50' : ''}">
            <div class="flex items-center justify-between gap-3">
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">${this.formatRuleType(rule.rule_type)}</span>
                  <span class="text-sm font-medium">${this.formatRuleValue(rule.rule_type, rule.rule_value)}</span>
                  ${!isActive ? '<span class="text-xs text-warning">(Inactive)</span>' : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button onclick="window.__readinessUI.ruleConfig.showEditForm('${rule.id}')" class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Edit">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                </button>
                <button onclick="window.__readinessUI.ruleConfig.deleteRule('${rule.id}')" class="p-1.5 rounded hover:bg-surface-elevated transition-colors text-danger" title="Delete">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
            </div>
          </div>`;
    }
    html += `</div></div>`;
    return html;
  }

  showAddForm() {
    const body = document.getElementById('rule-config-body');
    if (!body) return;

    body.innerHTML = `
      <div class="space-y-4">
        <h4 class="text-sm font-semibold">Add Rule</h4>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="rule-scope-select">Scope</label>
          <select id="rule-scope-select" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="milestone">This Milestone</option>
            <option value="project">Project-wide</option>
            <option value="company">Company-wide</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium mb-1.5" for="rule-type-select">Rule Type *</label>
          <select id="rule-type-select" onchange="window.__readinessUI.ruleConfig.onRuleTypeChange()" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="completion_policy">Completion Policy</option>
            <option value="readiness_threshold">Readiness Threshold</option>
            <option value="requirement_weight">Requirement Weight</option>
            <option value="optional_behavior">Optional Behavior</option>
            <option value="evidence_behavior">Evidence Behavior</option>
          </select>
        </div>
        <div id="rule-value-container">
          ${this.renderRuleValueInput('completion_policy')}
        </div>
        <div id="rule-form-error" class="hidden bg-danger/5 border border-danger/20 rounded-lg p-3 text-sm text-danger"></div>
        <div class="flex gap-3">
          <button onclick="window.__readinessUI.ruleConfig.submitAdd()" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Rule</button>
          <button onclick="window.__readinessUI.ruleConfig.renderRulesList()" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button>
        </div>
      </div>`;
  }

  showEditForm(ruleId) {
    const rule = this.rules.find(r => r.id === ruleId);
    if (!rule) return;

    const body = document.getElementById('rule-config-body');
    if (!body) return;

    body.innerHTML = `
      <div class="space-y-4">
        <h4 class="text-sm font-semibold">Edit Rule</h4>
        <div class="bg-surface-elevated/50 border border-border rounded-lg p-3">
          <p class="text-sm"><span class="font-medium">${this.formatRuleType(rule.rule_type)}</span> — ${this.getScopeLabel(rule)}</p>
        </div>
        <div id="rule-value-container">
          ${this.renderRuleValueInput(rule.rule_type, rule.rule_value)}
        </div>
        <div id="rule-form-error" class="hidden bg-danger/5 border border-danger/20 rounded-lg p-3 text-sm text-danger"></div>
        <div class="flex gap-3">
          <button onclick="window.__readinessUI.ruleConfig.submitEdit('${rule.id}', '${rule.rule_type}')" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Update Rule</button>
          <button onclick="window.__readinessUI.ruleConfig.renderRulesList()" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button>
        </div>
      </div>`;
  }

  onRuleTypeChange() {
    const type = document.getElementById('rule-type-select')?.value;
    const container = document.getElementById('rule-value-container');
    if (container && type) {
      container.innerHTML = this.renderRuleValueInput(type);
    }
  }

  renderRuleValueInput(ruleType, currentValue = '') {
    switch (ruleType) {
      case 'completion_policy':
        return `
          <label class="block text-sm font-medium mb-1.5" for="rule-value-input">Policy</label>
          <select id="rule-value-input" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="ALL_REQUIRED" ${currentValue === 'ALL_REQUIRED' ? 'selected' : ''}>ALL_REQUIRED — All required items must pass</option>
            <option value="THRESHOLD" ${currentValue === 'THRESHOLD' ? 'selected' : ''}>THRESHOLD — Use percentage threshold</option>
          </select>`;
      case 'readiness_threshold':
        return `
          <label class="block text-sm font-medium mb-1.5" for="rule-value-input">Threshold (0-100%)</label>
          <input type="number" id="rule-value-input" min="0" max="100" value="${currentValue || '80'}" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
          <p class="text-xs text-text-muted mt-1">Milestone is considered ready when readiness percentage reaches this threshold.</p>`;
      case 'requirement_weight':
        return `
          <div class="space-y-3">
            <div>
              <label class="block text-sm font-medium mb-1.5" for="rule-req-select">Requirement</label>
              <select id="rule-req-select" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
                <option value="">Select requirement...</option>
                ${this.parent.requirementConfig.requirements.map(r => {
                  const actName = this.parent.activities.find(a => a.id === r.required_task_id)?.task_name || r.required_task_id.slice(0, 8);
                  return `<option value="${r.id}">${this.parent.escapeHtml(actName)}</option>`;
                }).join('')}
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium mb-1.5" for="rule-value-input">Weight (positive number)</label>
              <input type="number" id="rule-value-input" min="0.1" step="0.1" value="${currentValue || '1'}" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
            </div>
          </div>`;
      case 'optional_behavior':
        return `
          <label class="block text-sm font-medium mb-1.5" for="rule-value-input">Optional Behavior</label>
          <select id="rule-value-input" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="EXCLUDE" ${currentValue === 'EXCLUDE' ? 'selected' : ''}>EXCLUDE — Optional items don't affect percentage</option>
            <option value="INCLUDE_IN_PERCENTAGE" ${currentValue === 'INCLUDE_IN_PERCENTAGE' ? 'selected' : ''}>INCLUDE_IN_PERCENTAGE — Optional items contribute to percentage</option>
          </select>`;
      case 'evidence_behavior':
        return `
          <label class="block text-sm font-medium mb-1.5" for="rule-value-input">Evidence Behavior</label>
          <select id="rule-value-input" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="NOT_SATISFIED" ${currentValue === 'NOT_SATISFIED' ? 'selected' : ''}>NOT_SATISFIED — No evidence = not satisfied</option>
            <option value="SATISFIED_WHEN_EMPTY" ${currentValue === 'SATISFIED_WHEN_EMPTY' ? 'selected' : ''}>SATISFIED_WHEN_EMPTY — No evidence = satisfied</option>
          </select>`;
      default:
        return `<input type="text" id="rule-value-input" value="${currentValue}" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm" />`;
    }
  }

  async submitAdd() {
    const scope = document.getElementById('rule-scope-select')?.value;
    const ruleType = document.getElementById('rule-type-select')?.value;
    const ruleValue = document.getElementById('rule-value-input')?.value;
    const reqSelect = document.getElementById('rule-req-select');
    const requirementId = reqSelect ? reqSelect.value : null;

    if (!ruleValue) {
      this.showFormError('Please provide a rule value.');
      return;
    }

    let projectId = null;
    let milestoneTaskId = null;

    if (scope === 'milestone') {
      projectId = this.parent.projectId;
      milestoneTaskId = this.currentMilestoneId;
    } else if (scope === 'project') {
      projectId = this.parent.projectId;
    }

    const body = {
      project_id: projectId,
      milestone_task_id: milestoneTaskId,
      rule_type: ruleType,
      rule_value: ruleValue,
    };

    if (ruleType === 'requirement_weight' && requirementId) {
      body.requirement_id = requirementId;
    }

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-rules', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (!result.success) {
      this.showFormError(result.error || 'Failed to create rule.');
      return;
    }

    showReadinessToast('Rule added successfully.', 'success');
    await this.loadRules(this.currentMilestoneId);
    this.parent.refresh();
  }

  async submitEdit(ruleId, ruleType) {
    const ruleValue = document.getElementById('rule-value-input')?.value;

    if (!ruleValue) {
      this.showFormError('Please provide a rule value.');
      return;
    }

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-rules', {
      method: 'PUT',
      body: JSON.stringify({ id: ruleId, rule_value: ruleValue }),
    });

    if (!result.success) {
      this.showFormError(result.error || 'Failed to update rule.');
      return;
    }

    showReadinessToast('Rule updated.', 'success');
    await this.loadRules(this.currentMilestoneId);
    this.parent.refresh();
  }

  async deleteRule(ruleId) {
    if (!confirm('Are you sure you want to delete this rule?')) return;

    const result = await readinessApiFetch('/workspace/api/milestone-readiness-rules', {
      method: 'POST',
      body: JSON.stringify({ action: 'delete', rule_id: ruleId }),
    });

    if (!result.success) {
      showReadinessToast(result.error || 'Failed to delete rule.', 'error');
      return;
    }

    showReadinessToast('Rule deleted.', 'success');
    await this.loadRules(this.currentMilestoneId);
    this.parent.refresh();
  }

  showFormError(message) {
    const el = document.getElementById('rule-form-error');
    if (el) {
      el.textContent = message;
      el.classList.remove('hidden');
    }
  }

  computeEffectiveDisplay() {
    // Client-side display only - follows same precedence logic for display purposes
    // Actual calculation always happens server-side
    const defaults = {
      completion_policy: 'ALL_REQUIRED',
      readiness_threshold: '100',
      optional_behavior: 'EXCLUDE',
      evidence_behavior: 'NOT_SATISFIED',
    };

    const activeRules = this.rules.filter(r => r.is_active === 1);

    // Scope precedence: milestone > project > company
    for (const rule of activeRules) {
      const scope = rule.milestone_task_id === this.currentMilestoneId ? 3 :
                    rule.project_id && !rule.milestone_task_id ? 2 :
                    !rule.project_id && !rule.milestone_task_id ? 1 : 0;

      if (rule.rule_type === 'completion_policy' || rule.rule_type === 'optional_behavior' || rule.rule_type === 'evidence_behavior') {
        const currentScope = defaults[`_scope_${rule.rule_type}`] || 0;
        if (scope >= currentScope) {
          defaults[rule.rule_type] = rule.rule_value;
          defaults[`_scope_${rule.rule_type}`] = scope;
        }
      }
      if (rule.rule_type === 'readiness_threshold') {
        const currentScope = defaults._scope_readiness_threshold || 0;
        if (scope >= currentScope) {
          defaults.readiness_threshold = rule.rule_value;
          defaults._scope_readiness_threshold = scope;
        }
      }
    }

    return defaults;
  }

  formatRuleType(type) {
    switch (type) {
      case 'completion_policy': return 'Completion Policy';
      case 'readiness_threshold': return 'Threshold';
      case 'requirement_weight': return 'Weight';
      case 'optional_behavior': return 'Optional Behavior';
      case 'evidence_behavior': return 'Evidence Behavior';
      default: return type;
    }
  }

  formatRuleValue(type, value) {
    switch (type) {
      case 'completion_policy':
        return value === 'ALL_REQUIRED' ? 'All Required' : 'Threshold';
      case 'readiness_threshold':
        return `${value}%`;
      case 'requirement_weight':
        return `Weight: ${value}`;
      case 'optional_behavior':
        return value === 'EXCLUDE' ? 'Exclude' : 'Include in %';
      case 'evidence_behavior':
        return value === 'NOT_SATISFIED' ? 'Not Satisfied' : 'Satisfied When Empty';
      default:
        return value;
    }
  }

  getScopeLabel(rule) {
    if (rule.milestone_task_id) return 'Milestone scope';
    if (rule.project_id) return 'Project scope';
    return 'Company scope';
  }

  close() {
    const modal = document.getElementById('rule-config-modal');
    if (modal) modal.remove();
  }
}

// ─── Global Instance ──────────────────────────────────────────────────────────

window.__readinessUI = new MilestoneReadinessUI();
