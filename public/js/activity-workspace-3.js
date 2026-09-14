/**
 * Activity Workspace — Client Controller (Part 3: Documents, History, Dependencies)
 * Phase 10.7
 */
(function() {
  'use strict';

  const AW = window.__AW;
  const $ = AW.$, show = AW.show, hide = AW.hide;
  const TASK_ID = window.__AW_TASK_ID;
  const PROJECT_ID = window.__AW_PROJECT_ID;

  // ─── Documents Section ───────────────────────────────────────────────
  window.renderDocuments = function() {
    const DATA = AW.DATA();
    const section = $('#aw-documents');
    const content = $('#aw-documents-content');
    const docs = DATA.documents || [];
    show(section);

    // Count
    $('#aw-docs-count').textContent = docs.length > 0 ? `${docs.length} file${docs.length > 1 ? 's' : ''}` : '';

    // Upload area: show whenever user can edit.
    // General document uploads do NOT satisfy evidence requirements.
    // Evidence is satisfied only through the Evidence section's explicit Link/Upload & Link actions.
    if (DATA.permissions.can_edit) {
      show($('#aw-upload-area'));
    } else {
      hide($('#aw-upload-area'));
    }

    if (docs.length === 0) {
      content.innerHTML = '<p class="text-xs text-text-muted py-2">No documents uploaded yet.</p>';
      return;
    }

    let html = '';
    const canEdit = DATA.permissions.can_edit;
    for (const doc of docs) {
      const size = formatFileSize(doc.file_size);
      const date = AW.formatDate(doc.created_at);
      html += `<div class="flex items-center gap-3 p-2 rounded-lg bg-surface border border-border/50 hover:border-border transition-colors">
        <div class="w-8 h-8 flex items-center justify-center rounded bg-blue-500/10 text-blue-400 shrink-0">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-xs text-text truncate">${doc.file_name}</p>
          <p class="text-[10px] text-text-muted">${size} · ${date}${doc.category ? ' · ' + doc.category : ''}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <a href="/workspace/api/project-documents?action=download&document_id=${doc.id}&project_id=${PROJECT_ID}" class="text-[10px] text-primary hover:underline">Download</a>
          ${canEdit ? `<button data-delete-doc="${doc.id}" data-delete-name="${doc.file_name}" class="text-[10px] text-red-400 hover:text-red-300 hover:underline">Delete</button>` : ''}
        </div>
      </div>`;
    }
    content.innerHTML = html;

    // Attach delete handlers
    content.querySelectorAll('[data-delete-doc]').forEach(btn => {
      btn.addEventListener('click', () => handleDeleteDocument(btn.dataset.deleteDoc, btn.dataset.deleteName));
    });
  };

  // ─── Format / Sample Section (reference/sample — NOT evidence) ─────────
  // Fetches the EFFECTIVE format server-side (override → frozen template → none).
  // Download is available to anyone authorized to view the activity (assignee
  // included). Replace/Remove-override are shown only to project-level editors.
  window.renderActivityFormat = async function() {
    const section = $('#aw-format');
    const content = $('#aw-format-content');
    if (!section || !content) return;
    show(section);
    content.innerHTML = '<span class="text-xs text-text-muted">Loading format…</span>';

    const DATA = AW.DATA();
    // Manage (Attach/Replace/Remove) requires PROJECT-LEVEL authority — mirrors the
    // server's authorizeProjectFormatManagement (admin/owner/BD/PD or project owner).
    // A plain activity assignee has can_edit=true but must NOT manage the format —
    // they get Download only. So we require admin OR (can_edit AND not merely the
    // assignee). The server remains the source of truth and rejects unauthorized calls.
    const perms = (DATA && DATA.permissions) || {};
    const canManage = !!(perms.is_admin || (perms.can_edit && !perms.is_assignee));

    let fmt = { source: 'none' };
    try {
      const res = await fetch(`/workspace/api/activity-formats?action=effective&task_id=${encodeURIComponent(TASK_ID)}`);
      const data = await res.json();
      fmt = (data && data.data) || { source: 'none' };
    } catch (e) {
      content.innerHTML = '<span class="text-xs text-red-400">Failed to load format.</span>';
      return;
    }

    const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const hasFormat = fmt && fmt.source && fmt.source !== 'none' && fmt.document_id;
    const isOverride = fmt && fmt.source === 'project_override';
    let html = '';

    if (hasFormat) {
      const badge = isOverride
        ? '<span class="text-[10px] px-2 py-0.5 bg-amber-500/10 text-amber-400 rounded-full">Project-specific override</span>'
        : `<span class="text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full">From Project Template${fmt.template_version ? ' (v' + fmt.template_version + ')' : ''}</span>`;
      html += `<div class="flex items-center justify-between gap-2">
        <span class="text-sm font-medium text-text truncate">📄 ${esc(fmt.file_name || 'Format')}</span>
        ${badge}
      </div>
      <div class="flex items-center gap-2 mt-2 flex-wrap">
        <a id="aw-format-download" href="/workspace/api/activity-formats?action=download&task_id=${encodeURIComponent(TASK_ID)}" target="_blank" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Download Format</a>`;
      if (canManage) {
        html += `<button id="aw-format-replace" class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-card">Replace for this Project</button>`;
        if (isOverride) {
          html += `<button id="aw-format-remove" class="px-2 py-1 text-xs border border-red-500/30 text-red-400 rounded hover:bg-red-500/10">Remove Override</button>`;
        }
      }
      html += `</div>`;
    } else {
      html += `<span class="text-xs text-text-muted">No format/sample provided.</span>`;
      if (canManage) {
        html += `<div class="mt-2"><button id="aw-format-attach" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors">Attach Format</button></div>`;
      }
    }
    html += `<div id="aw-format-msg" class="text-xs mt-2"></div>`;
    content.innerHTML = html;

    const msgEl = $('#aw-format-msg');
    const setMsg = (t, err) => { if (msgEl) { msgEl.textContent = t; msgEl.className = 'text-xs mt-2 ' + (err ? 'text-red-400' : 'text-green-400'); } };
    const fileInput = $('#aw-format-file-input');

    const triggerUpload = (action) => {
      if (!fileInput) return;
      fileInput.value = '';
      fileInput.onchange = async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('action', action);
        fd.append('task_id', TASK_ID);
        fd.append('file', file);
        setMsg('Uploading…', false);
        try {
          const res = await fetch('/workspace/api/activity-formats', { method: 'POST', body: fd });
          const data = await res.json();
          if (res.ok && data.success) { setMsg('Format saved.', false); window.renderActivityFormat(); }
          else setMsg(data.error || 'Upload failed.', true);
        } catch (e) { setMsg('Upload failed.', true); }
      };
      fileInput.click();
    };

    const attachBtn = $('#aw-format-attach');
    if (attachBtn) attachBtn.addEventListener('click', () => triggerUpload('attach_project'));
    const replaceBtn = $('#aw-format-replace');
    if (replaceBtn) replaceBtn.addEventListener('click', () => triggerUpload('replace_project'));
    const removeBtn = $('#aw-format-remove');
    if (removeBtn) removeBtn.addEventListener('click', async () => {
      if (!confirm('Remove the project-specific format override? The template format (if any) will apply again.')) return;
      setMsg('Removing…', false);
      try {
        const res = await fetch('/workspace/api/activity-formats', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'remove_project', task_id: TASK_ID }),
        });
        const data = await res.json();
        if (res.ok && data.success) { setMsg('Override removed.', false); window.renderActivityFormat(); }
        else setMsg(data.error || 'Remove failed.', true);
      } catch (e) { setMsg('Remove failed.', true); }
    });
  };

  async function handleDeleteDocument(documentId, fileName) {
    if (!confirm(`Delete "${fileName}"? This cannot be undone.`)) return;
    try {
      const res = await fetch('/workspace/api/project-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', document_id: documentId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to delete document');
        return;
      }
      AW.loadWorkspace();
    } catch (e) {
      alert('Network error: ' + (e.message || e));
    }
  }

  function formatFileSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  // File upload handler
  const fileInput = $('#aw-file-input');
  if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;

      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('project_id', PROJECT_ID);
        formData.append('activity_id', TASK_ID);
        formData.append('action', 'upload');

        try {
          const res = await fetch('/workspace/api/project-documents', {
            method: 'POST',
            body: formData,
          });
          if (!res.ok) {
            const json = await res.json().catch(() => ({}));
            alert(json.error || `Failed to upload ${file.name}`);
          }
        } catch (err) {
          alert(`Network error uploading ${file.name}`);
        }
      }
      // Reload to show new documents
      fileInput.value = '';
      AW.loadWorkspace();
    });
  }

  // ─── History Section ─────────────────────────────────────────────────
  window.renderHistory = function() {
    const DATA = AW.DATA();
    const section = $('#aw-history');
    const content = $('#aw-history-content');
    const events = DATA.timeline || [];

    if (events.length === 0) { hide(section); return; }
    show(section);

    const EVENT_ICONS = {
      'task.created': '➕',
      'task.status_changed': '🔄',
      'task.assigned': '👤',
      'task.reassigned': '🔀',
      'task.progress_updated': '📊',
      'task.dates_recorded': '📅',
      'activity.submitted': '↑',
      'activity.approved': '✓',
      'activity.rejected': '✗',
      'activity.evidence_satisfied': '📎',
      'activity.approval_requested': '🔔',
    };

    let html = '';
    for (const evt of events) {
      const icon = EVENT_ICONS[evt.event_type] || '•';
      const date = new Date(evt.created_at).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      let detail = evt.description || evt.event_type.replace(/[._]/g, ' ');
      if (evt.metadata) {
        try {
          const meta = typeof evt.metadata === 'string' ? JSON.parse(evt.metadata) : evt.metadata;
          if (meta.from_status && meta.to_status) {
            detail = `Status: ${meta.from_status} → ${meta.to_status}`;
          }
          if (meta.remarks) detail += ` — "${meta.remarks}"`;
        } catch {}
      }
      html += `<div class="flex items-start gap-2 py-1.5 text-xs border-b border-border/30 last:border-0">
        <span class="shrink-0 w-5 text-center">${icon}</span>
        <span class="flex-1 text-text-muted">${detail}</span>
        <span class="shrink-0 text-[10px] text-text-muted">${date}</span>
      </div>`;
    }
    content.innerHTML = html;
  };

  // ─── Dependencies Section ────────────────────────────────────────────
  window.renderDependencies = function() {
    const DATA = AW.DATA();
    const section = $('#aw-dependencies');
    const content = $('#aw-dependencies-content');
    const preds = DATA.dependencies.predecessors || [];
    const succs = DATA.dependencies.successors || [];

    if (preds.length === 0 && succs.length === 0) { hide(section); return; }
    show(section);

    let html = '';
    if (preds.length > 0) {
      html += '<div><p class="text-[10px] text-text-muted uppercase font-semibold mb-1">Predecessors (must finish before this)</p>';
      for (const dep of preds) {
        const statusCls = AW.STATUS_COLORS[dep.status] || AW.STATUS_COLORS.not_started;
        html += `<div class="flex items-center gap-2 py-1 text-xs">
          <span class="px-1.5 py-0.5 rounded text-[10px] ${statusCls}">${AW.STATUS_LABELS[dep.status] || dep.status}</span>
          <a href="/workspace/projects/${PROJECT_ID}/activities/${dep.task_id}/" class="text-primary hover:underline truncate">${dep.task_code} · ${dep.task_name}</a>
          <span class="text-[10px] text-text-muted ml-auto shrink-0">${dep.dependency_type}${dep.lag_days ? ' +' + dep.lag_days + 'd' : ''}</span>
        </div>`;
      }
      html += '</div>';
    }

    if (succs.length > 0) {
      html += '<div class="mt-3"><p class="text-[10px] text-text-muted uppercase font-semibold mb-1">Successors (waiting on this)</p>';
      for (const dep of succs) {
        const statusCls = AW.STATUS_COLORS[dep.status] || AW.STATUS_COLORS.not_started;
        html += `<div class="flex items-center gap-2 py-1 text-xs">
          <span class="px-1.5 py-0.5 rounded text-[10px] ${statusCls}">${AW.STATUS_LABELS[dep.status] || dep.status}</span>
          <a href="/workspace/projects/${PROJECT_ID}/activities/${dep.task_id}/" class="text-primary hover:underline truncate">${dep.task_code} · ${dep.task_name}</a>
          <span class="text-[10px] text-text-muted ml-auto shrink-0">${dep.dependency_type}${dep.lag_days ? ' +' + dep.lag_days + 'd' : ''}</span>
        </div>`;
      }
      html += '</div>';
    }
    content.innerHTML = html;
  };
})();
