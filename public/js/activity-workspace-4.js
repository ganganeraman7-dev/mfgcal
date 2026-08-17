/**
 * Activity Workspace — Client Controller (Part 4: Scheduling Controls)
 * Phase 11.3C-1: Activity Scheduling Controls UI
 *
 * Provides:
 *   - Schedule mode display and switching (auto ↔ manual)
 *   - Constraint type + date management (SNET, FNLT, MSO, MFO)
 *   - Constraint conflict display
 *   - Permission-aware controls (hides editable controls for non-authorized users)
 *   - Loading/error/success feedback
 *   - Double-submit prevention
 *   - Full refresh after scheduling mutations
 */
(function() {
  'use strict';

  const AW = window.__AW;
  const $ = AW.$, show = AW.show, hide = AW.hide;
  const TASK_ID = window.__AW_TASK_ID;
  const PROJECT_ID = window.__AW_PROJECT_ID;

  // ─── Constants ───────────────────────────────────────────────────────
  const CONSTRAINT_LABELS = {
    none: 'None',
    SNET: 'Start No Earlier Than',
    FNLT: 'Finish No Later Than',
    MSO: 'Must Start On',
    MFO: 'Must Finish On',
  };

  const CONSTRAINT_HINTS = {
    SNET: 'Activity cannot start before this date.',
    FNLT: 'Activity should finish no later than this date.',
    MSO: 'Activity is required to start on this date.',
    MFO: 'Activity is required to finish on this date.',
  };

  const MODE_LABELS = {
    auto: 'Auto',
    manual: 'Manual',
  };

  const MODE_CONFIRM_TEXT = {
    manual: 'Manual scheduling keeps this activity\'s current dates under user control. Dependencies remain connected, but the activity will no longer be automatically moved by CPM.',
    auto: 'Switching to Auto will allow the scheduling engine to recalculate this activity from its dependencies and constraints.',
  };

  // ─── State ───────────────────────────────────────────────────────────
  let isLoading = false;
  let pendingModeChange = null; // 'auto' or 'manual'

  // ─── Main Render Function ────────────────────────────────────────────
  window.renderScheduling = function() {
    const DATA = AW.DATA();
    const section = $('#aw-scheduling');
    const scheduling = DATA.scheduling;
    const perms = DATA.permissions;

    // Always show the scheduling section if scheduling data exists
    if (!scheduling) { hide(section); return; }
    show(section);

    // Reset feedback/loading states
    hideFeedback();
    hideLoading();

    // ─── Schedule Mode Display ───────────────────────────────────────────
    renderScheduleMode(scheduling, perms);

    // ─── Planned Dates (read-only) ───────────────────────────────────────
    renderPlannedDates(scheduling);

    // ─── Conflict Alert ──────────────────────────────────────────────────
    renderConflict(scheduling);

    // ─── Manual + Constraint Info Note ───────────────────────────────────
    renderManualConstraintInfo(scheduling);

    // ─── Scheduling Badge ────────────────────────────────────────────────
    renderSchedulingBadge(scheduling);

    // ─── Constraint Display/Controls ─────────────────────────────────────
    renderConstraint(scheduling, perms);
  };

  // ─── Schedule Mode ───────────────────────────────────────────────────
  function renderScheduleMode(scheduling, perms) {
    const modeValue = $('#aw-mode-value');
    const changeBtn = $('#aw-mode-change-btn');
    const panel = $('#aw-mode-panel');
    const mode = scheduling.schedule_mode || 'auto';

    // Display current mode
    if (mode === 'manual') {
      modeValue.className = 'text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300';
      modeValue.textContent = 'Manual';
    } else {
      modeValue.className = 'text-xs font-semibold px-2 py-0.5 rounded-full bg-green-500/20 text-green-300';
      modeValue.textContent = 'Auto';
    }

    // Show change button only for authorized users and appropriate activity states
    const status = AW.DATA().activity.status;
    const canChangeMode = perms.can_modify_schedule && !isTerminalStatus(status);
    if (canChangeMode) {
      show(changeBtn);
    } else {
      hide(changeBtn);
    }

    // Hide mode panel initially
    hide(panel);
    pendingModeChange = null;
  }

  // ─── Planned Dates ───────────────────────────────────────────────────
  function renderPlannedDates(scheduling) {
    const startEl = $('#aw-sched-planned-start');
    const finishEl = $('#aw-sched-planned-finish');

    if (scheduling.planned_start) {
      show(startEl);
      $('#aw-sched-planned-start-val').textContent = AW.formatDate(scheduling.planned_start);
    } else {
      hide(startEl);
    }

    if (scheduling.planned_finish) {
      show(finishEl);
      $('#aw-sched-planned-finish-val').textContent = AW.formatDate(scheduling.planned_finish);
    } else {
      hide(finishEl);
    }
  }

  // ─── Conflict Alert ──────────────────────────────────────────────────
  function renderConflict(scheduling) {
    const conflictEl = $('#aw-scheduling-conflict');
    const titleEl = $('#aw-conflict-title');
    const detailEl = $('#aw-conflict-detail');
    const iconEl = $('#aw-conflict-icon');

    if (!scheduling.constraint_conflict_status || scheduling.constraint_conflict_status === 'none') {
      hide(conflictEl);
      return;
    }

    show(conflictEl);

    if (scheduling.constraint_conflict_status === 'conflict') {
      conflictEl.className = 'mb-3 p-3 rounded-lg border text-xs bg-red-500/10 border-red-500/30 text-red-300';
      iconEl.className = 'w-4 h-4 shrink-0 mt-0.5 text-red-400';
      titleEl.textContent = 'Scheduling conflict';
    } else if (scheduling.constraint_conflict_status === 'warning') {
      conflictEl.className = 'mb-3 p-3 rounded-lg border text-xs bg-amber-500/10 border-amber-500/30 text-amber-300';
      iconEl.className = 'w-4 h-4 shrink-0 mt-0.5 text-amber-400';
      titleEl.textContent = 'Scheduling warning';
    }

    // Render backend-provided conflict details
    if (scheduling.constraint_conflict_details) {
      const details = scheduling.constraint_conflict_details;
      let detailText = '';

      if (details.description) {
        detailText = details.description;
      } else if (details.violation_days && details.constraint_type) {
        const typeLabel = CONSTRAINT_LABELS[details.constraint_type] || details.constraint_type;
        detailText = `${typeLabel} constraint is violated by ${details.violation_days} working day${details.violation_days > 1 ? 's' : ''}.`;
        if (details.constraint_date && details.calculated_date) {
          detailText += ` Requested: ${AW.formatDate(details.constraint_date)}. Calculated: ${AW.formatDate(details.calculated_date)}.`;
        }
      } else if (details.reason) {
        detailText = details.reason;
      } else if (typeof details === 'string') {
        detailText = details;
      }

      detailEl.textContent = detailText || 'The scheduling engine detected a conflict with this constraint.';
    } else {
      detailEl.textContent = 'The scheduling engine detected a conflict with this constraint.';
    }
  }

  // ─── Manual Mode + Constraint Info ───────────────────────────────────
  function renderManualConstraintInfo(scheduling) {
    const infoEl = $('#aw-manual-constraint-info');

    if (scheduling.schedule_mode === 'manual' &&
        scheduling.constraint_type && scheduling.constraint_type !== 'none') {
      show(infoEl);
    } else {
      hide(infoEl);
    }
  }

  // ─── Scheduling Badge ────────────────────────────────────────────────
  function renderSchedulingBadge(scheduling) {
    const badge = $('#aw-scheduling-badge');

    if (scheduling.constraint_conflict_status === 'conflict') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-300';
      badge.textContent = 'Conflict';
      show(badge);
    } else if (scheduling.constraint_conflict_status === 'warning') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300';
      badge.textContent = 'Warning';
      show(badge);
    } else if (scheduling.schedule_mode === 'manual') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300';
      badge.textContent = 'Manual';
      show(badge);
    } else if (scheduling.constraint_type && scheduling.constraint_type !== 'none') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300';
      badge.textContent = CONSTRAINT_LABELS[scheduling.constraint_type] || scheduling.constraint_type;
      show(badge);
    } else {
      hide(badge);
    }
  }

  // ─── Constraint Display/Controls ─────────────────────────────────────
  function renderConstraint(scheduling, perms) {
    const constraintValue = $('#aw-constraint-value');
    const constraintDateRow = $('#aw-constraint-date-row');
    const constraintDateValue = $('#aw-constraint-date-value');
    const effectiveDateRow = $('#aw-effective-date-row');
    const controls = $('#aw-constraint-controls');
    const status = AW.DATA().activity.status;
    const canModify = perms.can_modify_schedule && !isTerminalStatus(status);

    // Display current constraint
    const cType = scheduling.constraint_type || 'none';
    constraintValue.textContent = CONSTRAINT_LABELS[cType] || 'None';

    // Show constraint date if set
    if (cType !== 'none' && scheduling.constraint_date) {
      show(constraintDateRow);
      constraintDateValue.textContent = AW.formatDate(scheduling.constraint_date);
    } else {
      hide(constraintDateRow);
    }

    // Show effective vs requested date if applicable
    renderEffectiveDateComparison(scheduling);

    // Show controls for authorized users
    if (canModify) {
      show(controls);
      setupConstraintControls(scheduling);
    } else {
      hide(controls);
    }
  }

  // ─── Effective Date Comparison ───────────────────────────────────────
  function renderEffectiveDateComparison(scheduling) {
    const row = $('#aw-effective-date-row');
    const details = scheduling.constraint_conflict_details;

    if (!details) { hide(row); return; }

    // Show if backend provides both requested and effective/calculated dates
    const requestedDate = scheduling.constraint_date;
    const effectiveDate = details.effective_date || details.calculated_date;

    if (requestedDate && effectiveDate && requestedDate !== effectiveDate && scheduling.constraint_conflict_status !== 'conflict') {
      show(row);
      $('#aw-requested-date').textContent = AW.formatDate(requestedDate);
      $('#aw-effective-date').textContent = AW.formatDate(effectiveDate);
      $('#aw-effective-reason').textContent = details.reason || details.snap_reason || '';
    } else {
      hide(row);
    }
  }

  // ─── Setup Constraint Controls ───────────────────────────────────────
  function setupConstraintControls(scheduling) {
    const typeSelect = $('#aw-constraint-type-select');
    const dateGroup = $('#aw-constraint-date-input-group');
    const dateInput = $('#aw-constraint-date-input');
    const hintEl = $('#aw-constraint-hint');
    const actionsEl = $('#aw-constraint-actions');
    const saveBtn = $('#aw-constraint-save-btn');
    const removeBtn = $('#aw-constraint-remove-btn');

    // Set current values
    const currentType = scheduling.constraint_type || 'none';
    typeSelect.value = currentType;

    if (currentType !== 'none' && scheduling.constraint_date) {
      dateInput.value = scheduling.constraint_date;
    } else {
      dateInput.value = '';
    }

    // Show/hide date input based on type
    updateConstraintUI(typeSelect.value);

    // Show remove button only if constraint currently exists
    if (currentType !== 'none') {
      show(removeBtn);
    } else {
      hide(removeBtn);
    }
  }

  function updateConstraintUI(selectedType) {
    const dateGroup = $('#aw-constraint-date-input-group');
    const hintEl = $('#aw-constraint-hint');
    const actionsEl = $('#aw-constraint-actions');

    if (selectedType && selectedType !== 'none') {
      show(dateGroup);
      show(actionsEl);
      if (CONSTRAINT_HINTS[selectedType]) {
        hintEl.textContent = CONSTRAINT_HINTS[selectedType];
        show(hintEl);
      } else {
        hide(hintEl);
      }
    } else {
      hide(dateGroup);
      hide(hintEl);
      // Still show actions if there's an existing constraint to remove
      const DATA = AW.DATA();
      const currentType = DATA.scheduling.constraint_type || 'none';
      if (currentType !== 'none') {
        show(actionsEl);
      } else {
        hide(actionsEl);
      }
    }
  }

  // ─── Event Listeners ─────────────────────────────────────────────────

  // Schedule Mode — Change button
  document.addEventListener('click', function(e) {
    if (e.target && e.target.id === 'aw-mode-change-btn') {
      e.preventDefault();
      showModePanel();
    }
  });

  // Schedule Mode — Confirm button
  document.addEventListener('click', function(e) {
    if (e.target && e.target.id === 'aw-mode-confirm-btn') {
      e.preventDefault();
      confirmModeChange();
    }
  });

  // Schedule Mode — Cancel button
  document.addEventListener('click', function(e) {
    if (e.target && e.target.id === 'aw-mode-cancel-btn') {
      e.preventDefault();
      cancelModeChange();
    }
  });

  // Constraint type select — change event
  document.addEventListener('change', function(e) {
    if (e.target && e.target.id === 'aw-constraint-type-select') {
      updateConstraintUI(e.target.value);
    }
  });

  // Constraint — Save button
  document.addEventListener('click', function(e) {
    if (e.target && e.target.id === 'aw-constraint-save-btn') {
      e.preventDefault();
      saveConstraint();
    }
  });

  // Constraint — Remove button
  document.addEventListener('click', function(e) {
    if (e.target && e.target.id === 'aw-constraint-remove-btn') {
      e.preventDefault();
      removeConstraint();
    }
  });

  // ─── Schedule Mode Change Logic ──────────────────────────────────────
  function showModePanel() {
    const DATA = AW.DATA();
    const currentMode = DATA.scheduling.schedule_mode || 'auto';
    const newMode = currentMode === 'auto' ? 'manual' : 'auto';
    pendingModeChange = newMode;

    const panelText = $('#aw-mode-panel-text');
    panelText.textContent = MODE_CONFIRM_TEXT[newMode] || '';

    show($('#aw-mode-panel'));
    hide($('#aw-mode-change-btn'));
  }

  function cancelModeChange() {
    pendingModeChange = null;
    hide($('#aw-mode-panel'));
    show($('#aw-mode-change-btn'));
  }

  async function confirmModeChange() {
    if (isLoading || !pendingModeChange) return;

    const newMode = pendingModeChange;
    setLoading(true, 'Updating schedule mode…');

    try {
      const res = await fetch('/workspace/api/project-scheduling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_schedule_mode',
          project_id: PROJECT_ID,
          task_id: TASK_ID,
          schedule_mode: newMode,
        }),
      });

      let json;
      try { json = await res.json(); } catch { json = { error: 'Server returned non-JSON response (status ' + res.status + ')' }; }

      if (!res.ok || !json.success) {
        showFeedback('error', json.error || 'Failed to change schedule mode.');
        setLoading(false);
        cancelModeChange();
        return;
      }

      showFeedback('success', `Schedule mode changed to ${MODE_LABELS[newMode] || newMode}.`);
      pendingModeChange = null;
      setLoading(false);

      // Full refresh to get updated dates, conflicts, and state
      AW.loadWorkspace();
    } catch (e) {
      showFeedback('error', 'Network error: ' + (e.message || e));
      setLoading(false);
      cancelModeChange();
    }
  }

  // ─── Constraint Save Logic ───────────────────────────────────────────
  async function saveConstraint() {
    if (isLoading) return;

    const typeSelect = $('#aw-constraint-type-select');
    const dateInput = $('#aw-constraint-date-input');
    const constraintType = typeSelect.value;
    const constraintDate = dateInput.value;

    // Validation
    if (!constraintType || constraintType === 'none') {
      showFeedback('error', 'Please select a constraint type.');
      return;
    }

    if (!constraintDate) {
      showFeedback('error', 'Please enter a constraint date.');
      dateInput.focus();
      return;
    }

    // Validate date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(constraintDate)) {
      showFeedback('error', 'Invalid date format. Use YYYY-MM-DD.');
      dateInput.focus();
      return;
    }

    // Validate date is a real date
    const dateObj = new Date(constraintDate + 'T00:00:00');
    if (isNaN(dateObj.getTime())) {
      showFeedback('error', 'Invalid date value.');
      dateInput.focus();
      return;
    }

    setLoading(true, 'Saving constraint…');

    try {
      const res = await fetch('/workspace/api/project-scheduling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_constraint',
          project_id: PROJECT_ID,
          task_id: TASK_ID,
          constraint_type: constraintType,
          constraint_date: constraintDate,
        }),
      });

      let json;
      try { json = await res.json(); } catch { json = { error: 'Server returned non-JSON response (status ' + res.status + ')' }; }

      if (!res.ok || !json.success) {
        showFeedback('error', json.error || 'Failed to save constraint.');
        setLoading(false);
        return;
      }

      const typeLabel = CONSTRAINT_LABELS[constraintType] || constraintType;
      showFeedback('success', `Constraint set: ${typeLabel} (${AW.formatDate(constraintDate)}).`);
      setLoading(false);

      // Full refresh to show updated schedule
      AW.loadWorkspace();
    } catch (e) {
      showFeedback('error', 'Network error: ' + (e.message || e));
      setLoading(false);
    }
  }

  // ─── Constraint Remove Logic ─────────────────────────────────────────
  async function removeConstraint() {
    if (isLoading) return;

    if (!confirm('Remove the scheduling constraint from this activity?')) return;

    setLoading(true, 'Removing constraint…');

    try {
      const res = await fetch('/workspace/api/project-scheduling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_constraint',
          project_id: PROJECT_ID,
          task_id: TASK_ID,
        }),
      });

      let json;
      try { json = await res.json(); } catch { json = { error: 'Server returned non-JSON response (status ' + res.status + ')' }; }

      if (!res.ok || !json.success) {
        showFeedback('error', json.error || 'Failed to remove constraint.');
        setLoading(false);
        return;
      }

      showFeedback('success', 'Constraint removed. Schedule recalculated.');
      setLoading(false);

      // Full refresh to show updated schedule
      AW.loadWorkspace();
    } catch (e) {
      showFeedback('error', 'Network error: ' + (e.message || e));
      setLoading(false);
    }
  }

  // ─── Loading State ───────────────────────────────────────────────────
  function setLoading(loading, text) {
    isLoading = loading;
    const loadingEl = $('#aw-scheduling-loading');
    const loadingText = $('#aw-scheduling-loading-text');

    if (loading) {
      if (text) loadingText.textContent = text;
      show(loadingEl);
      disableControls(true);
    } else {
      hide(loadingEl);
      disableControls(false);
    }
  }

  function hideLoading() {
    hide($('#aw-scheduling-loading'));
    isLoading = false;
  }

  function disableControls(disabled) {
    const els = [
      '#aw-mode-change-btn',
      '#aw-mode-confirm-btn',
      '#aw-mode-cancel-btn',
      '#aw-constraint-type-select',
      '#aw-constraint-date-input',
      '#aw-constraint-save-btn',
      '#aw-constraint-remove-btn',
    ];
    els.forEach(function(sel) {
      const el = $(sel);
      if (el) {
        el.disabled = disabled;
        if (disabled) {
          el.classList.add('opacity-50', 'pointer-events-none');
        } else {
          el.classList.remove('opacity-50', 'pointer-events-none');
        }
      }
    });
  }

  // ─── Feedback ────────────────────────────────────────────────────────
  function showFeedback(type, message) {
    const feedbackEl = $('#aw-scheduling-feedback');
    const feedbackText = $('#aw-scheduling-feedback-text');

    feedbackText.textContent = message;

    if (type === 'success') {
      feedbackEl.className = 'mt-3 p-2 rounded-lg text-xs bg-green-500/10 border border-green-500/30 text-green-300';
    } else {
      feedbackEl.className = 'mt-3 p-2 rounded-lg text-xs bg-red-500/10 border border-red-500/30 text-red-300';
    }

    show(feedbackEl);

    // Auto-hide success after 5s
    if (type === 'success') {
      setTimeout(function() { hide(feedbackEl); }, 5000);
    }
  }

  function hideFeedback() {
    hide($('#aw-scheduling-feedback'));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────
  function isTerminalStatus(status) {
    return status === 'completed' || status === 'skipped';
  }
})();
