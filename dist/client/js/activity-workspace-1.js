/**
 * Activity Workspace — Client Controller (Part 1: Load + Header)
 * Phase 10.7
 */
(function() {
  'use strict';

  const TASK_ID = window.__AW_TASK_ID;
  const PROJECT_ID = window.__AW_PROJECT_ID;
  let DATA = null;

  // ─── Helpers ─────────────────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const show = (el) => { if (el) el.classList.remove('hidden'); };
  const hide = (el) => { if (el) el.classList.add('hidden'); };

  const STATUS_COLORS = {
    not_started: 'bg-gray-500/20 text-gray-300',
    in_progress: 'bg-blue-500/20 text-blue-300',
    submitted: 'bg-amber-500/20 text-amber-300',
    completed: 'bg-green-500/20 text-green-300',
    blocked: 'bg-purple-500/20 text-purple-300',
    skipped: 'bg-gray-500/20 text-gray-400',
  };
  const STATUS_LABELS = {
    not_started: 'Not Started',
    in_progress: 'In Progress',
    submitted: 'Submitted',
    completed: 'Completed',
    blocked: 'Blocked',
    skipped: 'Skipped',
  };
  const PRIORITY_COLORS = {
    critical: 'bg-red-500/20 text-red-300',
    high: 'bg-orange-500/20 text-orange-300',
    medium: 'bg-yellow-500/20 text-yellow-300',
    low: 'bg-green-500/20 text-green-300',
  };

  function formatDate(d) {
    if (!d) return '—';
    // Handle both date-only (2026-08-24) and datetime (2026-08-24 10:30:00) formats
    const str = d.includes('T') ? d : (d.includes(' ') ? d.replace(' ', 'T') : d + 'T00:00:00');
    const date = new Date(str);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function daysFromToday(dateStr) {
    if (!dateStr) return null;
    const today = new Date(); today.setHours(0,0,0,0);
    const target = new Date(dateStr + 'T00:00:00');
    return Math.ceil((target - today) / 86400000);
  }

  // ─── Load Data ───────────────────────────────────────────────────────
  async function loadWorkspace() {
    try {
      const res = await fetch(`/workspace/api/activity-workspace?task_id=${TASK_ID}&_t=${Date.now()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        showError(json.error || 'Failed to load activity');
        return;
      }
      DATA = json.data;
      hide($('#aw-loading'));
      renderAll();
    } catch (e) {
      showError('Network error loading activity');
    }
  }

  function showError(msg) {
    hide($('#aw-loading'));
    show($('#aw-error'));
    const el = $('#aw-error-message');
    if (el) el.textContent = typeof msg === 'string' ? msg : 'Failed to load activity.';
  }

  // ─── Render All Sections ─────────────────────────────────────────────
  function renderAll() {
    renderBreadcrumb();
    renderHeader();
    renderExecution();
    renderEvidence();
    renderApproval();
    if (window.renderActivityFormat) window.renderActivityFormat();
    renderDocuments();
    renderScheduling();
    renderHistory();
    renderDependencies();
  }

  // ─── Breadcrumb ──────────────────────────────────────────────────────
  function renderBreadcrumb() {
    const nav = $('#aw-breadcrumb');
    show(nav);
    const link = $('#aw-project-link');
    link.href = `/workspace/projects/${PROJECT_ID}/`;
    link.textContent = DATA.project.project_number + ' · ' + DATA.project.project_name;
    $('#aw-activity-name-crumb').textContent = DATA.activity.task_name;
  }

  // ─── Header ──────────────────────────────────────────────────────────
  function renderHeader() {
    const header = $('#aw-header');
    show(header);
    const act = DATA.activity;

    // Status badge
    const statusBadge = $('#aw-status-badge');
    statusBadge.className = `px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${STATUS_COLORS[act.status] || STATUS_COLORS.not_started}`;
    statusBadge.textContent = STATUS_LABELS[act.status] || act.status;

    // Priority badge
    const priBadge = $('#aw-priority-badge');
    const pri = act.priority || 'medium';
    priBadge.className = `px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${PRIORITY_COLORS[pri] || PRIORITY_COLORS.medium}`;
    priBadge.textContent = pri;

    // Name & description
    $('#aw-activity-name').textContent = act.task_name;
    $('#aw-activity-desc').textContent = act.description || '';

    // Project context
    $('#aw-project-info').textContent = DATA.project.project_number + ' · ' + DATA.project.project_name;

    // Customer
    if (DATA.project.customer_name) {
      show($('#aw-customer-context'));
      $('#aw-customer-name').textContent = DATA.project.customer_name;
    }

    // Department
    if (act.assigned_department_name) {
      show($('#aw-department-context'));
      $('#aw-department-name').textContent = act.assigned_department_name;
    }

    // Assignee
    if (act.assigned_user_name) {
      show($('#aw-assignee-context'));
      $('#aw-assignee-name').textContent = act.assigned_user_name;
    }

    // Due date badge
    if (act.planned_finish) {
      const days = daysFromToday(act.planned_finish);
      const dueBadge = $('#aw-due-badge');
      show(dueBadge);
      if (days < 0) {
        dueBadge.className = 'px-2.5 py-1 rounded-lg font-semibold text-xs bg-red-500/20 text-red-300';
        dueBadge.textContent = `Overdue by ${Math.abs(days)}d`;
      } else if (days === 0) {
        dueBadge.className = 'px-2.5 py-1 rounded-lg font-semibold text-xs bg-yellow-500/20 text-yellow-300';
        dueBadge.textContent = 'Due Today';
      } else if (days === 1) {
        dueBadge.className = 'px-2.5 py-1 rounded-lg font-semibold text-xs bg-yellow-500/20 text-yellow-300';
        dueBadge.textContent = 'Due Tomorrow';
      } else if (days <= 7) {
        dueBadge.className = 'px-2.5 py-1 rounded-lg font-semibold text-xs bg-amber-500/20 text-amber-300';
        dueBadge.textContent = `Due in ${days}d`;
      } else {
        dueBadge.className = 'px-2.5 py-1 rounded-lg font-semibold text-xs bg-green-500/20 text-green-300';
        dueBadge.textContent = `Due in ${days}d`;
      }
    }

    // Dates
    if (act.planned_start) { show($('#aw-planned-start')); $('#aw-planned-start span:last-child').textContent = formatDate(act.planned_start); }
    if (act.planned_finish) { show($('#aw-planned-finish')); $('#aw-planned-finish span:last-child').textContent = formatDate(act.planned_finish); }
    if (act.actual_start) { show($('#aw-actual-start')); $('#aw-actual-start span:last-child').textContent = formatDate(act.actual_start); }
    if (act.actual_finish) { show($('#aw-actual-finish')); $('#aw-actual-finish span:last-child').textContent = formatDate(act.actual_finish); }

    // Progress bar
    if (act.progress_percentage > 0) {
      show($('#aw-progress-bar'));
      $('#aw-progress-pct').textContent = act.progress_percentage + '%';
      $('#aw-progress-fill').style.width = act.progress_percentage + '%';
    }
  }

  // Expose for part 2
  window.__AW = { DATA: () => DATA, $, show, hide, STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS, formatDate, loadWorkspace, showError, renderAll };
  loadWorkspace();
})();
