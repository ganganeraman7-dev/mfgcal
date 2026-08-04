/**
 * RFQ Communication Composer — Recipient Picker + Chips/Tokens UX
 *
 * Features:
 * - Pre-fills TO with current pending workflow step owner
 * - Recipient chips/tokens (name • department × )
 * - Recipient picker with 3 sources: workflow participants, company users, manual email
 * - Deduplication between TO and CC
 * - Missing owner warning
 * - Internal: email + in-app. External: email only.
 */
(function () {
  'use strict';

  // ── Guard: only run if communication actions are visible ──
  const composerModal = document.getElementById('composer-modal');
  if (!composerModal) return;

  const pickerModal = document.getElementById('recipient-picker-modal');
  const rfqId = composerModal.dataset.rfqId || window.__rfqCommData?.rfqId;
  if (!rfqId) return;

  // ── State ──
  let currentCommType = 'reminder';
  let currentDefaults = null;
  let pickerTarget = 'to'; // 'to' or 'cc'
  let toRecipients = []; // Array of { user_id?, name, email, department_name, department_id?, is_external }
  let ccRecipients = [];
  let workflowParticipants = null; // cached
  let searchDebounce = null;

  // ── Utility ──
  function escAttr(s) { return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function escHtml(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ── Chip Rendering ──
  function renderChips(type) {
    const container = document.getElementById(type === 'to' ? 'composer-to-chips' : 'composer-cc-chips');
    if (!container) return;
    const recipients = type === 'to' ? toRecipients : ccRecipients;

    if (recipients.length === 0) {
      container.innerHTML = '<span class="chip-empty text-[11px] text-text-muted italic py-0.5 cursor-pointer hover:text-primary transition-colors">Click + Add Recipient below</span>';
      container.querySelector('.chip-empty')?.addEventListener('click', () => openPicker(type));
      return;
    }

    container.innerHTML = recipients.map((r, idx) => {
      const label = r.name
        ? `${escHtml(r.name)} • ${escHtml(r.department_name || 'External')}`
        : escHtml(r.email);
      const tooltip = r.email ? escAttr(r.email) : '';
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/10 border border-primary/20 rounded-full text-[11px] text-text max-w-[250px]" title="${tooltip}">
        <span class="truncate">${label}</span>
        <button type="button" data-type="${type}" data-idx="${idx}" class="chip-remove shrink-0 p-0.5 hover:bg-danger/20 rounded-full transition-colors" aria-label="Remove">
          <svg class="w-2.5 h-2.5 text-text-muted hover:text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </span>`;
    }).join('');

    // Attach remove handlers
    container.querySelectorAll('.chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.type;
        const i = parseInt(btn.dataset.idx, 10);
        if (t === 'to') toRecipients.splice(i, 1);
        else ccRecipients.splice(i, 1);
        renderChips(t);
      });
    });
  }

  // ── Add Recipient (with deduplication) ──
  function addRecipient(type, recipient) {
    const email = recipient.email.toLowerCase();
    // Check TO dedup
    if (toRecipients.some(r => r.email.toLowerCase() === email)) return false;
    // Check CC dedup
    if (ccRecipients.some(r => r.email.toLowerCase() === email)) return false;

    if (type === 'to') toRecipients.push(recipient);
    else ccRecipients.push(recipient);
    renderChips(type);
    return true;
  }

  // ══════════════════════════════════════════════════════════════
  // COMPOSER: Open / Close
  // ══════════════════════════════════════════════════════════════

  async function openComposer(type) {
    currentCommType = type;
    toRecipients = [];
    ccRecipients = [];
    workflowParticipants = null;

    // Reset UI
    document.getElementById('composer-error')?.classList.add('hidden');
    document.getElementById('composer-success')?.classList.add('hidden');
    document.getElementById('composer-warning')?.classList.add('hidden');
    const sendBtn = document.getElementById('btn-composer-send');
    if (sendBtn) { sendBtn.removeAttribute('disabled'); sendBtn.textContent = 'Send'; }

    // Set title + button color
    const titleEl = document.getElementById('composer-title');
    if (type === 'reminder') {
      if (titleEl) titleEl.textContent = 'Send Reminder';
      if (sendBtn) sendBtn.className = 'px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors';
    } else if (type === 'manager_escalation') {
      if (titleEl) titleEl.textContent = 'Escalate to Manager';
      if (sendBtn) sendBtn.className = 'px-4 py-2 bg-warning hover:bg-warning/80 text-white rounded-lg text-xs font-medium transition-colors';
    } else {
      if (titleEl) titleEl.textContent = 'Escalate to Management';
      if (sendBtn) sendBtn.className = 'px-4 py-2 bg-danger hover:bg-danger/80 text-white rounded-lg text-xs font-medium transition-colors';
    }

    // Fetch defaults from API
    try {
      const res = await fetch('/workspace/api/rfq-communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_defaults', communication_type: type, rfq_id: rfqId }),
      });
      const data = await res.json();
      if (data.defaults) {
        currentDefaults = data.defaults;
        document.getElementById('composer-subject').value = data.defaults.subject || '';
        document.getElementById('composer-message').value = data.defaults.message || '';

        // Populate TO recipients as chips
        const toRecs = (data.defaults.recipients || []).filter(r => r.type === 'to');
        toRecs.forEach(r => {
          if (r.email) {
            addRecipient('to', {
              user_id: r.user_id || '',
              name: r.name || '',
              email: r.email,
              department_name: r.department_name || '',
              department_id: r.department_id || '',
              is_external: !r.user_id,
            });
          }
        });

        // Populate CC recipients as chips
        const ccRecs = (data.defaults.recipients || []).filter(r => r.type === 'cc');
        ccRecs.forEach(r => {
          if (r.email) {
            addRecipient('cc', {
              user_id: r.user_id || '',
              name: r.name || '',
              email: r.email,
              department_name: r.department_name || '',
              department_id: r.department_id || '',
              is_external: !r.user_id,
            });
          }
        });

        // Show warnings (supports multiple warnings from parallel workflows)
        const warningEl = document.getElementById('composer-warning');
        const warnings = data.defaults.warnings || [];

        // Legacy single-warning fallback
        if (warnings.length === 0) {
          if (type === 'reminder' && data.defaults.owner_missing) {
            warnings.push('No responsible user is assigned to the current workflow step. Please add a recipient manually.');
          } else if (type === 'manager_escalation' && !data.defaults.manager_configured) {
            warnings.push('Manager not configured for one or more departments. Please add recipient manually.');
          } else if (type === 'management_escalation' && !data.defaults.management_configured) {
            warnings.push('Management recipient not configured. Please add recipient manually.');
          }
        }

        if (warnings.length > 0) {
          warningEl.innerHTML = warnings.map(w => `<div class="flex items-start gap-1.5"><span class="shrink-0">⚠</span><span>${escHtml(w)}</span></div>`).join('');
          warningEl.classList.remove('hidden');
        }
      }
    } catch (err) {
      console.error('Failed to fetch defaults:', err);
    }

    // Render initial chip state (may be empty if no defaults)
    renderChips('to');
    renderChips('cc');

    composerModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeComposer() {
    composerModal?.classList.add('hidden');
    document.body.style.overflow = '';
  }

  // ══════════════════════════════════════════════════════════════
  // RECIPIENT PICKER: Open / Close
  // ══════════════════════════════════════════════════════════════

  async function openPicker(target) {
    pickerTarget = target;
    const titleEl = document.getElementById('recipient-picker-title');
    if (titleEl) titleEl.textContent = `Add ${target === 'to' ? 'TO' : 'CC'} Recipient`;

    // Reset search
    const searchInput = document.getElementById('picker-company-search');
    if (searchInput) searchInput.value = '';
    document.getElementById('picker-company-results').innerHTML = '';
    document.getElementById('picker-manual-email').value = '';

    // Load workflow participants (cached)
    await loadWorkflowParticipants();

    pickerModal?.classList.remove('hidden');
  }

  function closePicker() {
    pickerModal?.classList.add('hidden');
  }

  async function loadWorkflowParticipants() {
    const list = document.getElementById('picker-participants-list');
    if (!list) return;

    if (workflowParticipants !== null) {
      renderParticipantsList(list);
      return;
    }

    list.innerHTML = '<p class="text-[11px] text-text-muted italic">Loading...</p>';

    try {
      const res = await fetch('/workspace/api/rfq-communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_workflow_participants', rfq_id: rfqId }),
      });
      const data = await res.json();
      workflowParticipants = data.participants || [];
      renderParticipantsList(list);
    } catch (err) {
      list.innerHTML = '<p class="text-[11px] text-danger">Failed to load participants.</p>';
    }
  }

  function renderParticipantsList(container) {
    if (!workflowParticipants || workflowParticipants.length === 0) {
      container.innerHTML = '<p class="text-[11px] text-text-muted italic">No workflow participants found.</p>';
      return;
    }

    // Filter out already-added
    const added = new Set([...toRecipients, ...ccRecipients].map(r => r.email.toLowerCase()));
    const available = workflowParticipants.filter(p => !added.has(p.email.toLowerCase()));

    if (available.length === 0) {
      container.innerHTML = '<p class="text-[11px] text-text-muted italic">All participants already added.</p>';
      return;
    }

    container.innerHTML = available.map(p => `
      <button type="button" class="picker-participant-btn w-full text-left px-2.5 py-2 hover:bg-surface-elevated rounded-lg transition-colors group" data-user-id="${escAttr(p.user_id)}" data-name="${escAttr(p.name)}" data-email="${escAttr(p.email)}" data-dept="${escAttr(p.department_name)}" data-dept-id="${escAttr(p.department_id)}">
        <div class="text-xs font-medium text-text group-hover:text-primary">${escHtml(p.name)}</div>
        <div class="text-[10px] text-text-muted">${escHtml(p.department_name)}${p.role ? ' • ' + escHtml(p.role) : ''}</div>
        <div class="text-[10px] text-text-muted">${escHtml(p.email)}</div>
      </button>
    `).join('');

    container.querySelectorAll('.picker-participant-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        addRecipient(pickerTarget, {
          user_id: btn.dataset.userId,
          name: btn.dataset.name,
          email: btn.dataset.email,
          department_name: btn.dataset.dept,
          department_id: btn.dataset.deptId || '',
          is_external: false,
        });
        renderParticipantsList(container);
      });
    });
  }

  // ── Company User Search ──
  async function searchCompanyUsersHandler(query) {
    const resultsEl = document.getElementById('picker-company-results');
    if (!resultsEl) return;

    if (query.length < 2) {
      resultsEl.innerHTML = '<p class="text-[11px] text-text-muted italic">Type at least 2 characters...</p>';
      return;
    }

    resultsEl.innerHTML = '<p class="text-[11px] text-text-muted italic">Searching...</p>';

    try {
      const excludeIds = [...toRecipients, ...ccRecipients].filter(r => r.user_id).map(r => r.user_id);
      const res = await fetch('/workspace/api/rfq-communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'search_company_users', query, exclude_ids: excludeIds }),
      });
      const data = await res.json();
      const users = data.users || [];

      if (users.length === 0) {
        resultsEl.innerHTML = '<p class="text-[11px] text-text-muted italic">No users found.</p>';
        return;
      }

      resultsEl.innerHTML = users.map(u => `
        <button type="button" class="picker-user-btn w-full text-left px-2.5 py-2 hover:bg-surface-elevated rounded-lg transition-colors group" data-user-id="${escAttr(u.user_id)}" data-name="${escAttr(u.name)}" data-email="${escAttr(u.email)}" data-dept="${escAttr(u.department_name)}" data-dept-id="${escAttr(u.department_id)}">
          <div class="text-xs font-medium text-text group-hover:text-primary">${escHtml(u.name)}</div>
          <div class="text-[10px] text-text-muted">${escHtml(u.department_name)} • ${escHtml(u.email)}</div>
        </button>
      `).join('');

      resultsEl.querySelectorAll('.picker-user-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          addRecipient(pickerTarget, {
            user_id: btn.dataset.userId,
            name: btn.dataset.name,
            email: btn.dataset.email,
            department_name: btn.dataset.dept,
            department_id: btn.dataset.deptId || '',
            is_external: false,
          });
          // Refresh participant list and search results
          const partList = document.getElementById('picker-participants-list');
          if (partList) renderParticipantsList(partList);
          // Re-run search to update exclude list
          const searchInput = document.getElementById('picker-company-search');
          if (searchInput && searchInput.value.trim().length >= 2) {
            searchCompanyUsersHandler(searchInput.value.trim());
          }
        });
      });
    } catch (err) {
      resultsEl.innerHTML = '<p class="text-[11px] text-danger">Search failed.</p>';
    }
  }

  // ── Manual Email Handler ──
  function addManualEmail() {
    const input = document.getElementById('picker-manual-email');
    if (!input) return;
    const email = input.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      input.classList.add('border-danger');
      setTimeout(() => input.classList.remove('border-danger'), 1500);
      return;
    }
    const added = addRecipient(pickerTarget, {
      user_id: '',
      name: '',
      email: email,
      department_name: '',
      department_id: '',
      is_external: true,
    });
    if (added) {
      input.value = '';
    } else {
      input.classList.add('border-warning');
      setTimeout(() => input.classList.remove('border-warning'), 1500);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // SEND COMMUNICATION
  // ══════════════════════════════════════════════════════════════

  async function sendCommunication() {
    const btn = document.getElementById('btn-composer-send');
    const errEl = document.getElementById('composer-error');
    const successEl = document.getElementById('composer-success');

    // Collect recipients from state
    const recipients = [];
    toRecipients.forEach(r => {
      recipients.push({
        type: 'to',
        email: r.email,
        user_id: r.user_id || undefined,
        name: r.name || undefined,
        is_external: r.is_external || !r.user_id,
      });
    });
    ccRecipients.forEach(r => {
      recipients.push({
        type: 'cc',
        email: r.email,
        user_id: r.user_id || undefined,
        name: r.name || undefined,
        is_external: r.is_external || !r.user_id,
      });
    });

    if (recipients.filter(r => r.type === 'to').length === 0) {
      if (errEl) { errEl.textContent = 'Please add at least one TO recipient.'; errEl.classList.remove('hidden'); }
      return;
    }

    const subject = document.getElementById('composer-subject')?.value?.trim();
    const message = document.getElementById('composer-message')?.value?.trim();

    if (!subject) { if (errEl) { errEl.textContent = 'Subject is required.'; errEl.classList.remove('hidden'); } return; }
    if (!message) { if (errEl) { errEl.textContent = 'Message is required.'; errEl.classList.remove('hidden'); } return; }

    if (btn) { btn.textContent = 'Sending...'; btn.setAttribute('disabled', 'true'); }
    if (errEl) errEl.classList.add('hidden');
    if (successEl) successEl.classList.add('hidden');

    try {
      const requestId = crypto.randomUUID();
      const res = await fetch('/workspace/api/rfq-communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_communication',
          communication_type: currentCommType,
          rfq_id: rfqId,
          request_id: requestId,
          recipients,
          subject,
          message,
          workflow_step_id: currentDefaults?.workflow_step_id || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (successEl) successEl.classList.remove('hidden');
        if (btn) btn.textContent = 'Sent ✓';
        loadCommunicationHistory();
        setTimeout(() => closeComposer(), 1500);
      } else {
        if (errEl) { errEl.textContent = data.error || 'Failed to send.'; errEl.classList.remove('hidden'); }
        if (btn) { btn.textContent = 'Send'; btn.removeAttribute('disabled'); }
      }
    } catch (err) {
      if (errEl) { errEl.textContent = 'Network error. Please try again.'; errEl.classList.remove('hidden'); }
      if (btn) { btn.textContent = 'Send'; btn.removeAttribute('disabled'); }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // COMMUNICATION HISTORY
  // ══════════════════════════════════════════════════════════════

  async function loadCommunicationHistory() {
    try {
      const res = await fetch('/workspace/api/rfq-communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_history', rfq_id: rfqId }),
      });
      const data = await res.json();
      const container = document.getElementById('communication-history');
      const list = document.getElementById('comm-history-list');
      if (!container || !list) return;

      if (data.history && data.history.length > 0) {
        container.classList.remove('hidden');
        list.innerHTML = data.history.slice(0, 15).map(entry => {
          const ts = new Date(entry.created_at + 'Z');
          const dateStr = ts.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' }) + ' ' + ts.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
          const typeLabel = entry.communication_type === 'reminder' ? '📧 Reminder'
            : entry.communication_type === 'manager_escalation' ? '⚡ Manager Escalation'
            : '🚨 Management Escalation';
          const sourceLabel = entry.source === 'automatic' ? 'Auto' : 'Manual';
          const toEmails = (entry.recipients || []).filter(r => r.type === 'to').map(r => r.name || r.email).join(', ');
          return `<div class="flex gap-2 border-b border-border pb-1.5 last:border-0">
            <div class="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${entry.communication_type === 'reminder' ? 'bg-primary' : 'bg-danger'}"></div>
            <div class="flex-1 min-w-0">
              <p class="text-text font-medium">${typeLabel} · <span class="text-text-muted font-normal">${sourceLabel}</span></p>
              <p class="text-text-muted text-[10px]">${toEmails ? 'To: ' + escHtml(toEmails) + ' · ' : ''}${entry.sent_by_name || 'System'} · ${dateStr}</p>
            </div>
          </div>`;
        }).join('');
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // EVENT BINDINGS
  // ══════════════════════════════════════════════════════════════

  // Composer open buttons
  document.getElementById('btn-send-reminder')?.addEventListener('click', () => openComposer('reminder'));
  document.getElementById('btn-escalate-manager')?.addEventListener('click', () => openComposer('manager_escalation'));
  document.getElementById('btn-escalate-management')?.addEventListener('click', () => openComposer('management_escalation'));

  // Composer close
  document.getElementById('btn-composer-close')?.addEventListener('click', closeComposer);
  document.getElementById('btn-composer-cancel')?.addEventListener('click', closeComposer);
  document.getElementById('composer-modal-backdrop')?.addEventListener('click', closeComposer);

  // Send button
  document.getElementById('btn-composer-send')?.addEventListener('click', sendCommunication);

  // Add Recipient buttons → open picker
  document.getElementById('btn-add-to')?.addEventListener('click', () => openPicker('to'));
  document.getElementById('btn-add-cc')?.addEventListener('click', () => openPicker('cc'));

  // Picker close
  document.getElementById('btn-picker-close')?.addEventListener('click', closePicker);
  document.getElementById('recipient-picker-backdrop')?.addEventListener('click', closePicker);

  // Picker: company user search with debounce
  document.getElementById('picker-company-search')?.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => searchCompanyUsersHandler(e.target.value.trim()), 300);
  });

  // Picker: manual email add
  document.getElementById('btn-picker-add-manual')?.addEventListener('click', addManualEmail);
  document.getElementById('picker-manual-email')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addManualEmail(); }
  });

  // Escape key handling
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (pickerModal && !pickerModal.classList.contains('hidden')) {
        closePicker();
      } else if (!composerModal.classList.contains('hidden')) {
        closeComposer();
      }
    }
  });

  // Load history on page load
  loadCommunicationHistory();
})();
