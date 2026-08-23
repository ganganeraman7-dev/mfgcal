/**
 * TPI-7: Reconciliation UI
 *
 * Client-side logic for the "Update Existing Timeplan" workflow.
 * Extends the import UI with reconciliation-specific views:
 *   - Reconciliation trigger (from completed import history)
 *   - Reconciliation preview (change set visualization)
 *   - Confirmation dialog
 *   - Apply progress and result display
 *
 * Requires: projectId variable defined via define:vars in parent page.
 */
(function initReconciliationUI() {
  'use strict';

  const reconcileSection = document.getElementById('timeplan-reconciliation-section');
  if (!reconcileSection) return;

  // ═══════════════════════════════════════════════════════════════════════════
  // STATE
  // ═══════════════════════════════════════════════════════════════════════════

  let currentReconciliation = null;
  let currentImportId = null;
  let currentProjectId = typeof projectId !== 'undefined' ? projectId : null;

  // ═══════════════════════════════════════════════════════════════════════════
  // API HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  async function apiPost(action, data = {}) {
    const resp = await fetch('/workspace/api/timeplan-import/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
    });
    return resp.json();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RECONCILIATION TRIGGER
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start reconciliation for a completed import.
   * Called from the import history list when user clicks "Update Existing".
   */
  window.startReconciliation = async function(importId, projectId) {
    currentImportId = importId;
    currentProjectId = projectId;

    showReconciliationModal();
    showStep('progress');
    setProgress('Computing reconciliation...', 30);

    try {
      const result = await apiPost('reconcile', {
        import_id: importId,
        project_id: projectId,
      });

      if (!result.success) {
        showStep('error');
        setErrorMessage(result.error || 'Reconciliation failed');
        return;
      }

      currentReconciliation = result.data.reconciliation;
      showStep('preview');
      renderReconciliationPreview(currentReconciliation);
    } catch (err) {
      showStep('error');
      setErrorMessage('Network error: ' + (err.message || 'Unknown error'));
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // MODAL MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════

  function showReconciliationModal() {
    const modal = document.getElementById('reconciliation-modal');
    const backdrop = document.getElementById('reconciliation-modal-backdrop');
    if (modal) modal.classList.remove('hidden');
    if (backdrop) backdrop.classList.remove('hidden');
  }

  function closeReconciliationModal() {
    const modal = document.getElementById('reconciliation-modal');
    const backdrop = document.getElementById('reconciliation-modal-backdrop');
    if (modal) modal.classList.add('hidden');
    if (backdrop) backdrop.classList.add('hidden');
    currentReconciliation = null;
    currentImportId = null;
  }

  function showStep(step) {
    const steps = ['progress', 'preview', 'confirm', 'applying', 'success', 'error'];
    steps.forEach(s => {
      const el = document.getElementById('reconciliation-step-' + s);
      if (el) el.classList.toggle('hidden', s !== step);
    });
  }

  function setProgress(message, percent) {
    const msgEl = document.getElementById('reconciliation-progress-msg');
    const barEl = document.getElementById('reconciliation-progress-bar');
    if (msgEl) msgEl.textContent = message;
    if (barEl) barEl.style.width = percent + '%';
  }

  function setErrorMessage(msg) {
    const el = document.getElementById('reconciliation-error-message');
    if (el) el.textContent = msg;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PREVIEW RENDERING
  // ═══════════════════════════════════════════════════════════════════════════

  function renderReconciliationPreview(recon) {
    const container = document.getElementById('reconciliation-preview-content');
    if (!container) return;

    const s = recon.summary;
    const threeWayBadge = recon.threeWayComparison
      ? '<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">Three-way comparison</span>'
      : '<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">Two-way comparison</span>';

    let html = `
      <div class="mb-4">
        <h4 class="text-sm font-semibold text-gray-700 mb-2">Reconciliation Summary ${threeWayBadge}</h4>
        <div class="grid grid-cols-3 gap-3 text-sm">
          <div class="bg-green-50 border border-green-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-green-700">${s.newTasks}</div>
            <div class="text-green-600">New Tasks</div>
          </div>
          <div class="bg-blue-50 border border-blue-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-blue-700">${s.modifiedTasks}</div>
            <div class="text-blue-600">Modified</div>
          </div>
          <div class="bg-gray-50 border border-gray-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-gray-600">${s.unchangedTasks}</div>
            <div class="text-gray-500">Unchanged</div>
          </div>
          <div class="bg-red-50 border border-red-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-red-700">${s.removedCandidates}</div>
            <div class="text-red-600">Removed</div>
          </div>
          <div class="bg-orange-50 border border-orange-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-orange-700">${s.unmatchedTasks}</div>
            <div class="text-orange-600">Unmatched</div>
          </div>
          <div class="bg-purple-50 border border-purple-200 rounded p-2 text-center">
            <div class="text-lg font-bold text-purple-700">${s.conflicts}</div>
            <div class="text-purple-600">Conflicts</div>
          </div>
        </div>
      </div>
    `;

    // Dependency summary
    if (s.dependenciesAdded || s.dependenciesRemoved || s.dependenciesModified) {
      html += `
        <div class="mb-4 text-sm text-gray-600 border-t pt-3">
          <strong>Dependencies:</strong>
          ${s.dependenciesAdded ? `+${s.dependenciesAdded} added` : ''}
          ${s.dependenciesRemoved ? `-${s.dependenciesRemoved} removed` : ''}
          ${s.dependenciesModified ? `~${s.dependenciesModified} modified` : ''}
        </div>
      `;
    }

    // Conflicts section (blocking)
    if (s.conflicts > 0) {
      html += `
        <div class="mb-4 bg-red-50 border border-red-300 rounded p-3">
          <h5 class="text-sm font-semibold text-red-800 mb-2">⚠️ Blocking Conflicts (${s.conflicts})</h5>
          <p class="text-xs text-red-700 mb-2">These conflicts must be resolved before applying. Tasks were modified both locally and in the imported source.</p>
          <div class="max-h-40 overflow-y-auto">
            ${renderItemList(recon.conflicts, 'conflict')}
          </div>
        </div>
      `;
    }

    // New tasks section
    const newItems = recon.items.filter(i => i.action === 'CREATE');
    if (newItems.length > 0) {
      html += renderSection('New Tasks', newItems, 'create', 'green');
    }

    // Modified tasks section
    const modItems = recon.items.filter(i => i.action === 'UPDATE');
    if (modItems.length > 0) {
      html += renderSection('Modified Tasks', modItems, 'update', 'blue');
    }

    // Removed tasks section
    const remItems = recon.items.filter(i => i.action === 'REMOVE');
    if (remItems.length > 0) {
      html += `
        <div class="mb-4 bg-red-50 border border-red-200 rounded p-3">
          <h5 class="text-sm font-semibold text-red-700 mb-2">🗑️ Tasks to Remove (${remItems.length})</h5>
          <p class="text-xs text-red-600 mb-2">These imported tasks are no longer present in the source file and will be removed.</p>
          <div class="max-h-40 overflow-y-auto">
            ${renderItemList(remItems, 'remove')}
          </div>
        </div>
      `;
    }

    // Unmatched tasks
    const unmatchedItems = recon.items.filter(i => i.action === 'UNMATCHED');
    if (unmatchedItems.length > 0) {
      html += renderSection('Unmatched Tasks', unmatchedItems, 'unmatched', 'orange');
    }

    // Action buttons
    const canConfirm = s.conflicts === 0;
    html += `
      <div class="flex justify-end gap-2 pt-3 border-t">
        <button id="btn-reconciliation-cancel" class="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50">
          Cancel
        </button>
        <button id="btn-reconciliation-confirm" class="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed" ${canConfirm ? '' : 'disabled'}>
          ${canConfirm ? 'Confirm & Apply Changes' : 'Resolve Conflicts First'}
        </button>
      </div>
    `;

    container.innerHTML = html;

    // Bind button events
    const cancelBtn = document.getElementById('btn-reconciliation-cancel');
    const confirmBtn = document.getElementById('btn-reconciliation-confirm');

    if (cancelBtn) cancelBtn.addEventListener('click', closeReconciliationModal);
    if (confirmBtn && canConfirm) confirmBtn.addEventListener('click', confirmAndApply);
  }

  function renderSection(title, items, type, color) {
    const maxShow = 10;
    const shown = items.slice(0, maxShow);
    const remaining = items.length - maxShow;

    return `
      <div class="mb-4">
        <h5 class="text-sm font-semibold text-${color}-700 mb-2">${title} (${items.length})</h5>
        <div class="max-h-40 overflow-y-auto">
          ${renderItemList(shown, type)}
          ${remaining > 0 ? `<p class="text-xs text-gray-500 mt-1">...and ${remaining} more</p>` : ''}
        </div>
      </div>
    `;
  }

  function renderItemList(items, type) {
    return items.map(item => {
      let detail = '';
      if (type === 'update' && item.changedFields && item.changedFields.length > 0) {
        detail = '<div class="text-xs text-gray-500 mt-0.5">' +
          item.changedFields.map(f => `${f.field}: "${formatValue(f.oldValue)}" → "${formatValue(f.newValue)}"`).join(', ') +
          '</div>';
      } else if (type === 'conflict') {
        detail = `<div class="text-xs text-red-600 mt-0.5">${item.reason}</div>`;
      } else if (type === 'remove') {
        detail = `<div class="text-xs text-red-500 mt-0.5">External ID: ${item.externalTaskId || 'unknown'}</div>`;
      } else if (type === 'unmatched') {
        detail = `<div class="text-xs text-orange-600 mt-0.5">${item.reason}</div>`;
      }

      return `
        <div class="py-1 px-2 border-b border-gray-100 last:border-0">
          <div class="text-sm font-medium text-gray-800">${escapeHtml(item.taskName)}</div>
          ${detail}
        </div>
      `;
    }).join('');
  }

  function formatValue(val) {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    return String(val);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CONFIRM AND APPLY
  // ═══════════════════════════════════════════════════════════════════════════

  async function confirmAndApply() {
    if (!currentImportId || !currentProjectId) return;

    showStep('applying');
    setProgress('Confirming reconciliation...', 40);

    try {
      // Step 1: Confirm
      const confirmResult = await apiPost('confirm_reconciliation', {
        import_id: currentImportId,
      });

      if (!confirmResult.success) {
        showStep('error');
        setErrorMessage(confirmResult.error || 'Confirmation failed');
        return;
      }

      setProgress('Applying changes atomically...', 70);

      // Step 2: Apply
      const applyResult = await apiPost('apply_reconciliation', {
        import_id: currentImportId,
        project_id: currentProjectId,
      });

      if (!applyResult.success) {
        showStep('error');
        setErrorMessage(applyResult.error || 'Apply failed. No changes were made.');
        return;
      }

      setProgress('Complete!', 100);

      // Show success
      showStep('success');
      const successContent = document.getElementById('reconciliation-success-content');
      if (successContent) {
        const r = applyResult.data.apply_result;
        successContent.innerHTML = `
          <div class="text-center py-4">
            <div class="text-green-600 text-3xl mb-2">✓</div>
            <h4 class="text-lg font-semibold text-gray-800 mb-3">Reconciliation Applied Successfully</h4>
            <div class="grid grid-cols-3 gap-3 text-sm mb-4">
              <div class="bg-green-50 rounded p-2">
                <div class="font-bold text-green-700">${r.tasksCreated}</div>
                <div class="text-green-600 text-xs">Created</div>
              </div>
              <div class="bg-blue-50 rounded p-2">
                <div class="font-bold text-blue-700">${r.tasksUpdated}</div>
                <div class="text-blue-600 text-xs">Updated</div>
              </div>
              <div class="bg-red-50 rounded p-2">
                <div class="font-bold text-red-700">${r.tasksRemoved}</div>
                <div class="text-red-600 text-xs">Removed</div>
              </div>
            </div>
            <p class="text-xs text-gray-500">Dependencies: +${r.dependenciesAdded} / -${r.dependenciesRemoved} / ~${r.dependenciesModified}</p>
            <button id="btn-reconciliation-close" class="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm">
              Close
            </button>
          </div>
        `;
        const closeBtn = document.getElementById('btn-reconciliation-close');
        if (closeBtn) closeBtn.addEventListener('click', () => {
          closeReconciliationModal();
          // Reload page to reflect changes
          window.location.reload();
        });
      }
    } catch (err) {
      showStep('error');
      setErrorMessage('Network error: ' + (err.message || 'Unknown error'));
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODAL CLOSE HANDLERS
  // ═══════════════════════════════════════════════════════════════════════════

  const closeBtn = document.getElementById('reconciliation-modal-close');
  const backdrop = document.getElementById('reconciliation-modal-backdrop');
  if (closeBtn) closeBtn.addEventListener('click', closeReconciliationModal);
  if (backdrop) backdrop.addEventListener('click', closeReconciliationModal);
})();
