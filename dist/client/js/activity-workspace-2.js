/**
 * Activity Workspace — Client Controller (Part 2: Execution, Evidence, Approval)
 * Phase 10.7
 */
(function() {
  'use strict';

  const AW = window.__AW;
  const $ = AW.$, show = AW.show, hide = AW.hide;
  const TASK_ID = window.__AW_TASK_ID;

  // ─── Execution Section ───────────────────────────────────────────────
  window.renderExecution = function() {
    const DATA = AW.DATA();
    const section = $('#aw-execution');
    const content = $('#aw-execution-content');
    const perms = DATA.permissions;
    const act = DATA.activity;
    show(section);

    let html = '';

    // Current state description
    const stateMessages = {
      not_started: 'This activity has not been started yet.',
      in_progress: 'This activity is currently in progress.',
      submitted: 'This activity has been submitted and is awaiting approval.',
      completed: 'This activity has been completed.',
      blocked: 'This activity is blocked by a dependency.',
      skipped: 'This activity has been skipped.',
    };
    html += `<p class="text-sm text-text-muted">${stateMessages[act.status] || ''}</p>`;

    // Action buttons based on allowed transitions
    if (perms.can_edit && perms.allowed_transitions.length > 0) {
      html += '<div class="flex flex-wrap gap-2 mt-2">';
      for (const transition of perms.allowed_transitions) {
        const btn = getTransitionButton(transition, act, DATA);
        if (btn) html += btn;
      }
      html += '</div>';
    }

    // Waiting states
    if (act.status === 'submitted' && DATA.approval.requires_approval && DATA.approval.current_status === 'pending') {
      html += `<div class="mt-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-300 flex items-center gap-2">
        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        Waiting for approval. The approver will be notified.
      </div>`;
    }

    content.innerHTML = html;

    // Attach event listeners
    content.querySelectorAll('[data-transition]').forEach(btn => {
      btn.addEventListener('click', () => handleTransition(btn.dataset.transition));
    });
  };

  function getTransitionButton(transition, act, DATA) {
    const configs = {
      in_progress: { label: act.status === 'not_started' ? 'Start Activity' : 'Resume Work', cls: 'bg-primary text-white hover:bg-primary/80', icon: '▶' },
      submitted: { label: DATA.approval.requires_approval ? 'Submit for Approval' : 'Submit', cls: 'bg-amber-600 text-white hover:bg-amber-700', icon: '↑' },
      completed: { label: 'Mark Complete', cls: 'bg-green-600 text-white hover:bg-green-700', icon: '✓' },
      not_started: { label: 'Revert to Not Started', cls: 'bg-surface border border-border text-text-muted hover:bg-surface-card', icon: '←' },
      blocked: { label: 'Mark Blocked', cls: 'bg-purple-600/20 text-purple-300 border border-purple-500/30 hover:bg-purple-600/30', icon: '⊘' },
      skipped: { label: 'Skip Activity', cls: 'bg-surface border border-border text-text-muted hover:bg-surface-card', icon: '⏭' },
    };
    const c = configs[transition];
    if (!c) return null;

    // Disable submit if evidence incomplete
    let disabled = '';
    let tooltip = '';
    if (transition === 'submitted' && DATA.evidence.requirements.length > 0 && !DATA.evidence.validation.is_complete) {
      disabled = 'opacity-50 cursor-not-allowed pointer-events-none';
      tooltip = `title="Cannot submit: ${DATA.evidence.validation.total_required - DATA.evidence.validation.satisfied_required} required evidence items missing"`;
    }

    return `<button data-transition="${transition}" ${tooltip} class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${c.cls} ${disabled}">
      ${c.icon} ${c.label}
    </button>`;
  }

  async function handleTransition(newStatus) {
    const DATA = AW.DATA();
    if (!confirm(`Change status to "${AW.STATUS_LABELS[newStatus] || newStatus}"?`)) return;
    try {
      const res = await fetch('/workspace/api/project-activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_status', task_id: TASK_ID, new_status: newStatus }),
      });
      let json;
      try { json = await res.json(); } catch { json = { error: 'Server returned non-JSON response (status ' + res.status + ')' }; }
      if (!res.ok || json.error) {
        alert(json.error || json.errors?.[0]?.message || 'Failed to update status');
        return;
      }
      // Reload workspace
      AW.loadWorkspace();
    } catch (e) {
      alert('Network error: ' + (e.message || e));
    }
  }

  // ─── Evidence Section ────────────────────────────────────────────────
  window.renderEvidence = function() {
    const DATA = AW.DATA();
    const section = $('#aw-evidence');
    const list = $('#aw-evidence-list');
    const reqs = DATA.evidence.requirements;

    if (!reqs || reqs.length === 0) { hide(section); return; }
    show(section);

    // Badge
    const badge = $('#aw-evidence-badge');
    const v = DATA.evidence.validation;
    if (v.is_complete) {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-300';
      badge.textContent = `${v.satisfied_required}/${v.total_required} Complete`;
    } else {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300';
      badge.textContent = `${v.satisfied_required}/${v.total_required} Required`;
    }

    let html = '';
    for (const req of reqs) {
      const satisfied = req.is_satisfied === 1 || !!req.satisfied_document_id;
      const required = req.is_required === 1;
      const icon = satisfied
        ? '<svg class="w-4 h-4 text-green-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'
        : required
          ? '<svg class="w-4 h-4 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>'
          : '<svg class="w-4 h-4 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>';

      const docName = req.satisfied_document_name || '';
      const reqLabel = required ? '' : '<span class="text-[10px] text-text-muted ml-1">(optional)</span>';

      html += `<div class="flex items-center gap-3 p-2 rounded-lg ${satisfied ? 'bg-green-500/5' : 'bg-surface'} border border-border/50">
        ${icon}
        <div class="flex-1 min-w-0">
          <span class="text-xs text-text">${req.requirement_label}${reqLabel}</span>
          ${docName ? `<p class="text-[10px] text-text-muted truncate mt-0.5">📄 ${docName}</p>` : ''}
        </div>
        <span class="text-[10px] text-text-muted shrink-0">${req.document_category}</span>
      </div>`;
    }
    list.innerHTML = html;
  };

  // ─── Approval Section ────────────────────────────────────────────────
  window.renderApproval = function() {
    const DATA = AW.DATA();
    const section = $('#aw-approval');
    if (!DATA.approval.requires_approval) { hide(section); return; }
    show(section);

    const badge = $('#aw-approval-status-badge');
    const content = $('#aw-approval-content');
    const status = DATA.approval.current_status;

    // Status badge
    if (status === 'pending') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300';
      badge.textContent = 'Pending';
    } else if (status === 'approved') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-300';
      badge.textContent = 'Approved';
    } else if (status === 'rejected') {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-300';
      badge.textContent = 'Rejected';
    } else {
      badge.className = 'ml-auto text-xs px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-400';
      badge.textContent = 'Not Submitted';
    }

    let html = '';

    // Approver actions (if user can approve and status is pending)
    if (DATA.permissions.can_approve && status === 'pending' && DATA.approval.current_request) {
      html += `<div class="p-3 bg-primary/5 border border-primary/20 rounded-lg space-y-2">
        <p class="text-xs text-text">This activity requires your approval decision.</p>
        <textarea id="aw-approval-remarks" rows="2" placeholder="Remarks (required for rejection)" class="w-full text-xs bg-surface border border-border rounded-lg px-3 py-2 text-text placeholder:text-text-muted focus:outline-none focus:border-primary"></textarea>
        <div class="flex gap-2">
          <button id="aw-btn-approve" class="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-600 text-white hover:bg-green-700 transition-colors">✓ Approve</button>
          <button id="aw-btn-reject" class="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors">✗ Reject</button>
        </div>
      </div>`;
    }

    // Current request info
    const req = DATA.approval.current_request;
    if (req) {
      html += `<div class="text-xs text-text-muted space-y-1">
        <p>Submitted by: <span class="text-text">${req.requested_by_name || '—'}</span></p>
        <p>Date: <span class="text-text">${AW.formatDate(req.requested_at)}</span></p>
        ${req.decision_remarks ? `<p>Remarks: <span class="text-text">"${req.decision_remarks}"</span></p>` : ''}
      </div>`;
    }

    // History
    if (DATA.approval.history.length > 1) {
      html += '<div class="mt-3 pt-3 border-t border-border"><p class="text-[10px] text-text-muted uppercase font-semibold mb-1">Approval History</p>';
      for (const h of DATA.approval.history) {
        const statusIcon = h.status === 'approved' ? '✓' : h.status === 'rejected' ? '✗' : '⏳';
        html += `<div class="flex items-center gap-2 text-[11px] text-text-muted py-0.5">
          <span>${statusIcon}</span>
          <span>${h.status}</span>
          <span class="text-text">${h.approver_name || h.requested_by_name || ''}</span>
          <span class="ml-auto">${AW.formatDate(h.decided_at || h.requested_at)}</span>
        </div>`;
      }
      html += '</div>';
    }

    content.innerHTML = html;

    // Attach approval handlers
    const approveBtn = $('#aw-btn-approve');
    const rejectBtn = $('#aw-btn-reject');
    if (approveBtn) approveBtn.addEventListener('click', () => handleApprovalAction('approve'));
    if (rejectBtn) rejectBtn.addEventListener('click', () => handleApprovalAction('reject'));
  };

  async function handleApprovalAction(action) {
    const DATA = AW.DATA();
    const remarks = ($('#aw-approval-remarks') || {}).value || '';
    if (action === 'reject' && remarks.trim().length < 5) {
      alert('Please provide a reason for rejection (min 5 characters).');
      return;
    }
    if (!confirm(`${action === 'approve' ? 'Approve' : 'Reject'} this activity?`)) return;
    try {
      const res = await fetch('/workspace/api/activity-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          approval_id: DATA.approval.current_request.id,
          remarks: remarks || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        alert(json.error || `Failed to ${action}`);
        return;
      }
      AW.loadWorkspace();
    } catch (e) {
      alert('Network error');
    }
  }
})();
