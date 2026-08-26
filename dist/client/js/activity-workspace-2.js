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
      const isApprover = DATA.permissions.can_approve;
      const waitMsg = isApprover
        ? 'This activity is pending your approval.'
        : 'Waiting for approval. The approver has been notified.';
      html += `<div class="mt-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-300 flex items-center gap-2">
        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        ${waitMsg}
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

    const canEdit = DATA.permissions.can_edit;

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

      if (satisfied) {
        // ─── Satisfied: show linked document + View + Unlink ───
        html += `<div class="flex items-center gap-3 p-3 rounded-lg bg-green-500/5 border border-green-500/20">
          ${icon}
          <div class="flex-1 min-w-0">
            <span class="text-xs text-text">${req.requirement_label}${reqLabel}</span>
            ${docName ? `<p class="text-[10px] text-text-muted truncate mt-0.5">📄 ${docName}</p>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${req.satisfied_document_id ? `<a href="/workspace/api/project-documents?action=download&document_id=${req.satisfied_document_id}&project_id=${window.__AW_PROJECT_ID}" class="text-[10px] text-primary hover:underline">View</a>` : ''}
            ${canEdit ? `<button data-unlink-req="${req.id}" class="text-[10px] text-red-400 hover:text-red-300 hover:underline">Unlink</button>` : ''}
          </div>
        </div>`;
      } else {
        // ─── Not Satisfied: show Link Existing + Upload & Link ───
        html += `<div class="p-3 rounded-lg bg-surface border border-border/50 space-y-2">
          <div class="flex items-center gap-3">
            ${icon}
            <div class="flex-1 min-w-0">
              <span class="text-xs text-text">${req.requirement_label}${reqLabel}</span>
              <p class="text-[10px] text-text-muted mt-0.5">Category: ${req.document_category}</p>
            </div>
          </div>
          ${canEdit ? `<div class="flex items-center gap-2 pl-7">
            <button data-link-req="${req.id}" data-link-cat="${req.document_category}" class="px-2.5 py-1 rounded text-[11px] font-medium bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 transition-colors">
              📎 Link Existing Document
            </button>
            <label class="px-2.5 py-1 rounded text-[11px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 transition-colors cursor-pointer">
              ⬆ Upload &amp; Link
              <input type="file" class="hidden" data-upload-link-req="${req.id}" data-upload-link-cat="${req.document_category}" />
            </label>
          </div>` : ''}
        </div>`;
      }
    }
    list.innerHTML = html;

    // ─── Attach event handlers ─────────────────────────────────────────
    // Unlink buttons
    list.querySelectorAll('[data-unlink-req]').forEach(btn => {
      btn.addEventListener('click', () => handleUnlink(btn.dataset.unlinkReq));
    });

    // Link Existing Document buttons
    list.querySelectorAll('[data-link-req]').forEach(btn => {
      btn.addEventListener('click', () => openDocumentSelector(btn.dataset.linkReq, btn.dataset.linkCat));
    });

    // Upload & Link file inputs
    list.querySelectorAll('[data-upload-link-req]').forEach(input => {
      input.addEventListener('change', (e) => handleUploadAndLink(e.target, input.dataset.uploadLinkReq, input.dataset.uploadLinkCat));
    });
  };

  // ─── Evidence: Unlink Document ───────────────────────────────────────
  async function handleUnlink(requirementId) {
    if (!confirm('Unlink this document from the evidence requirement?')) return;
    try {
      const res = await fetch('/workspace/api/activity-evidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unlink_document', requirement_id: requirementId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to unlink document');
        return;
      }
      AW.loadWorkspace();
    } catch (e) {
      alert('Network error: ' + (e.message || e));
    }
  }

  // ─── Evidence: Link Existing Document (selector modal) ───────────────
  function openDocumentSelector(requirementId, category) {
    const DATA = AW.DATA();
    // Combine activity + project level documents, de-duplicate by id
    const allDocs = [];
    const seen = new Set();
    const addDocs = (docs) => {
      for (const d of (docs || [])) {
        if (!seen.has(d.id)) { seen.add(d.id); allDocs.push(d); }
      }
    };
    addDocs(DATA.documents);
    addDocs(DATA.project_documents);

    // Filter by matching category (case-insensitive) if category is set
    const matchingDocs = category
      ? allDocs.filter(d => (d.category || '').toLowerCase() === category.toLowerCase())
      : allDocs;

    // Also prepare unfiltered list for "Show All" toggle
    const hasFiltered = matchingDocs.length !== allDocs.length;

    // Build modal HTML
    let docListHtml = '';
    if (matchingDocs.length === 0 && allDocs.length === 0) {
      docListHtml = '<p class="text-xs text-text-muted py-4 text-center">No documents available. Upload a document first.</p>';
    } else if (matchingDocs.length === 0) {
      docListHtml = `<p class="text-xs text-text-muted py-4 text-center">No documents with category "${category}" found.</p>`;
    } else {
      for (const doc of matchingDocs) {
        const size = formatEvidenceFileSize(doc.file_size);
        docListHtml += `<button data-select-doc="${doc.id}" class="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-primary/10 border border-transparent hover:border-primary/30 transition-colors text-left">
          <div class="w-7 h-7 flex items-center justify-center rounded bg-blue-500/10 text-blue-400 shrink-0">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-xs text-text truncate">${doc.file_name}</p>
            <p class="text-[10px] text-text-muted">${size}${doc.category ? ' · ' + doc.category : ''}</p>
          </div>
        </button>`;
      }
    }

    // Show all docs option when category filter is active and there are additional docs
    let showAllHtml = '';
    if (hasFiltered && allDocs.length > 0) {
      showAllHtml = `<div class="border-t border-border mt-2 pt-2">
        <button id="aw-evidence-show-all" class="text-[11px] text-primary hover:underline">Show all ${allDocs.length} documents (ignore category filter)</button>
      </div>`;
    }

    const modal = document.createElement('div');
    modal.id = 'aw-evidence-link-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="absolute inset-0 bg-black/60" data-close-modal></div>
      <div class="relative bg-surface-card border border-border rounded-xl w-full max-w-md max-h-[70vh] flex flex-col shadow-xl">
        <div class="p-4 border-b border-border flex items-center justify-between shrink-0">
          <h3 class="text-sm font-semibold text-text">Link Existing Document</h3>
          <button data-close-modal class="text-text-muted hover:text-text text-lg leading-none">&times;</button>
        </div>
        ${category ? `<div class="px-4 pt-3 text-[10px] text-text-muted">Showing documents with category: <span class="font-semibold text-text">${category}</span></div>` : ''}
        <div class="flex-1 overflow-y-auto p-4 space-y-1" id="aw-evidence-doc-list">
          ${docListHtml}
          ${showAllHtml}
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Close modal handlers
    modal.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', () => modal.remove());
    });

    // Close on Escape
    const escHandler = (e) => { if (e.key === 'Escape') { modal.remove(); document.removeEventListener('keydown', escHandler); } };
    document.addEventListener('keydown', escHandler);

    // Select document handlers
    modal.querySelectorAll('[data-select-doc]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const docId = btn.dataset.selectDoc;
        modal.remove();
        document.removeEventListener('keydown', escHandler);
        await linkDocumentToRequirement(requirementId, docId);
      });
    });

    // Show All toggle
    const showAllBtn = modal.querySelector('#aw-evidence-show-all');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        let allHtml = '';
        for (const doc of allDocs) {
          const size = formatEvidenceFileSize(doc.file_size);
          allHtml += `<button data-select-doc="${doc.id}" class="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-primary/10 border border-transparent hover:border-primary/30 transition-colors text-left">
            <div class="w-7 h-7 flex items-center justify-center rounded bg-blue-500/10 text-blue-400 shrink-0">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-xs text-text truncate">${doc.file_name}</p>
              <p class="text-[10px] text-text-muted">${size}${doc.category ? ' · ' + doc.category : ''}</p>
            </div>
          </button>`;
        }
        const listEl = modal.querySelector('#aw-evidence-doc-list');
        listEl.innerHTML = allHtml;
        listEl.querySelectorAll('[data-select-doc]').forEach(btn2 => {
          btn2.addEventListener('click', async () => {
            const docId2 = btn2.dataset.selectDoc;
            modal.remove();
            document.removeEventListener('keydown', escHandler);
            await linkDocumentToRequirement(requirementId, docId2);
          });
        });
      });
    }
  }

  // ─── Evidence: Link document API call ────────────────────────────────
  async function linkDocumentToRequirement(requirementId, documentId) {
    try {
      const res = await fetch('/workspace/api/activity-evidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link_document', requirement_id: requirementId, document_id: documentId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to link document');
        return;
      }
      AW.loadWorkspace();
    } catch (e) {
      alert('Network error: ' + (e.message || e));
    }
  }

  // ─── Evidence: Upload & Link ─────────────────────────────────────────
  async function handleUploadAndLink(input, requirementId, category) {
    const file = input.files && input.files[0];
    if (!file) return;
    input.value = '';

    try {
      // Step 1: Upload the document to the activity
      const formData = new FormData();
      formData.append('file', file);
      formData.append('project_id', window.__AW_PROJECT_ID);
      formData.append('activity_id', window.__AW_TASK_ID);
      formData.append('action', 'upload');
      formData.append('category', category || 'other');

      const uploadRes = await fetch('/workspace/api/project-documents', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.success) {
        alert(uploadData.error || 'Failed to upload file');
        return;
      }

      const newDocId = uploadData.data && uploadData.data.document_id;
      if (!newDocId) {
        alert('Upload succeeded but no document ID returned');
        AW.loadWorkspace();
        return;
      }

      // Step 2: Link the uploaded document to the evidence requirement
      const linkRes = await fetch('/workspace/api/activity-evidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link_document', requirement_id: requirementId, document_id: newDocId }),
      });
      const linkData = await linkRes.json();
      if (!linkRes.ok || !linkData.success) {
        // Upload succeeded, link failed — still refresh to show the uploaded doc
        alert(linkData.error || 'File uploaded but linking failed. You can link it manually.');
      }

      AW.loadWorkspace();
    } catch (e) {
      alert('Network error: ' + (e.message || e));
    }
  }

  // ─── Evidence: File size formatter ───────────────────────────────────
  function formatEvidenceFileSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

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

    // Approver actions (removed — approval actions remain ONLY in /workspace/approvals/)
    if (DATA.permissions.can_approve && status === 'pending' && DATA.approval.current_request) {
      html += `<div class="p-3 bg-primary/5 border border-primary/20 rounded-lg space-y-2">
        <p class="text-xs text-text">This activity is pending your approval decision.</p>
        <a href="/workspace/approvals/?approval_id=${DATA.approval.current_request.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-white hover:bg-primary/90 transition-colors">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"/></svg>
          View in Approval Inbox
        </a>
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
