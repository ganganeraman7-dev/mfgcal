// RFQ Closure (Won/Lost) — Business Development Stage
// Complete commercial closure workflow for Quote Submitted RFQs
(function() {
  const section = document.getElementById('quote-submitted-docs-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canUpload = section.dataset.canUpload === 'true';
  const accessLevel = section.dataset.accessLevel || 'full'; // 'full' or 'read_only'
  const rfqNumber = section.dataset.rfqNumber || '';
  const customerName = section.dataset.customerName || '';
  const projectName = section.dataset.projectName || '';
  const partName = section.dataset.partName || '';
  const quoteValue = section.dataset.quoteValue || '';
  const currency = section.dataset.currency || 'INR';
  const quoteSubmittedAt = section.dataset.quoteSubmittedAt || '';
  const winProbability = section.dataset.winProbability || '';
  const expectedAwardDate = section.dataset.expectedAwardDate || '';
  const currentOwner = section.dataset.currentOwner || '';
  const userName = section.dataset.userName || '';
  const userDept = section.dataset.userDept || '';

  const API_URL = `/workspace/rfqs/${rfqId}/documents/quote-submitted`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const DOWNLOAD_ALL_URL = `/workspace/rfqs/${rfqId}/documents/download-all`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv','msg','eml']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let archiveData = null;
  let responseSummary = null;
  let notes = [];
  let timeline = [];
  let revisions = [];
  let selectedFile = null;

  const REVISIONS_URL = `/workspace/rfqs/${rfqId}/documents/quote-revisions`;

  // --- Utilities ---
  function fmtSize(b) { if (!b) return '0 B'; return b < 1024 ? b + ' B' : b < 1048576 ? (b/1024).toFixed(1) + ' KB' : (b/1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return '—'; const d = new Date(dt.includes('Z') ? dt : dt+'Z'); const ist = new Date(d.getTime() + 5.5*60*60*1000); const day = ist.getUTCDate().toString().padStart(2,'0'); const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; const mon = months[ist.getUTCMonth()]; const yr = ist.getUTCFullYear(); let hr = ist.getUTCHours(); const min = ist.getUTCMinutes().toString().padStart(2,'0'); const ampm = hr >= 12 ? 'pm' : 'am'; hr = hr % 12 || 12; return `${day} ${mon} ${yr} ${hr.toString().padStart(2,'0')}:${min} ${ampm}`; }
  function fmtDateShort(dt) { if (!dt) return '—'; const d = new Date(dt.includes('Z') ? dt : dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}); }
  function fmtDateInput(dt) { if (!dt) return ''; return dt.slice(0,10); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s||''; return d.innerHTML; }
  function fmtCurrency(val) { if (!val) return '—'; return currency + ' ' + Number(val).toLocaleString('en-IN', {minimumFractionDigits: 0, maximumFractionDigits: 2}); }
  function daysSince(dt) { if (!dt) return '—'; const d = new Date(dt.includes('Z') ? dt : dt+'Z'); const now = new Date(); return Math.floor((now - d) / 86400000); }
  function spinner() { return '<svg class="animate-spin h-4 w-4 inline-block mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>'; }

  // --- Load Data ---
  async function loadData() {
    try {
      // Load lightweight data first (fast) — render immediately
      const [summaryRes, revisionsRes] = await Promise.all([
        fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`),
        fetch(REVISIONS_URL)
      ]);
      if (revisionsRes.ok) {
        const revisionsData = await revisionsRes.json();
        revisions = revisionsData.revisions || [];
      }
      if (summaryRes.ok) {
        const summaryData = await summaryRes.json();
        responseSummary = summaryData;
        // Load persisted activities from the database
        if (summaryData.activities && summaryData.activities.length > 0) {
          for (const a of summaryData.activities) {
            const meta = a.metadata ? (typeof a.metadata === 'string' ? JSON.parse(a.metadata) : a.metadata) : {};
            timeline.push({
              type: a.type || 'system',
              date: a.created_at || '',
              user: a.user_name || 'System',
              title: a.description || '',
              remarks: a.description || '',
              description: meta.changes ? meta.changes.join('\n') : (meta.description || ''),
              category: categorize(a.type || 'system')
            });
            // Populate notes array for the Commercial Notes section
            if (a.type === 'note') {
              notes.push({
                content: meta.description || a.description || '',
                user_name: a.user_name || 'Unknown',
                department: '',
                created_at: a.created_at || '',
                type: 'note'
              });
            }
          }
        }
      }
      render();
      // Load archive data in background (heavy — ALL documents) for Customer Communication section
      loadArchiveData();
    } catch (e) {
      section.innerHTML = '<div class="bg-surface-card border border-border rounded-xl p-6 text-center"><p class="text-xs text-danger">Failed to load RFQ closure data. Please refresh.</p></div>';
    }
  }

  async function loadArchiveData() {
    try {
      const archiveRes = await fetch(API_URL);
      if (!archiveRes.ok) return;
      archiveData = await archiveRes.json();
      // Re-render to show customer communication docs
      render();
    } catch (e) { /* non-critical — UI still works without archive */ }
  }

  // --- Main Render ---
  function render() {
    let html = '';
    // Read-only banner for Management
    if (accessLevel === 'read_only') {
      html += '<div class="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 mb-4 flex items-center gap-2"><svg class="w-4 h-4 text-amber-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg><span class="text-xs text-amber-300 font-medium">Management View — Read Only. Commercial decisions are managed by Business Development.</span></div>';
    }
    html += renderPageHeader();
    html += renderCustomerCommunication();
    html += renderCommercialNotes();
    html += renderQuoteRevisionHistory();
    html += renderFinalDecision();
    section.innerHTML = html;
    attachAllListeners();
  }



  // ==========================================================
  // SECTION: Page Header
  // ==========================================================
  function renderPageHeader() {
    const daysSubmitted = daysSince(quoteSubmittedAt);
    const rs = responseSummary || {};
    const custStatus = rs.customer_response_status || '';
    const curWinProb = rs.win_probability ?? winProbability ?? '';
    const awardDate = rs.expected_award_date || expectedAwardDate || '';
    const nextFollowup = rs.next_followup_date || '';

    // Determine commercial health
    let healthLabel = 'Active';
    let healthColor = 'text-green-400 bg-green-500/10';
    if (custStatus === 'po_received') { healthLabel = 'PO Received'; healthColor = 'text-green-400 bg-green-500/10'; }
    else if (custStatus === 'price_revision_requested') { healthLabel = 'Revision Requested'; healthColor = 'text-amber-400 bg-amber-500/10'; }
    else if (custStatus === 'on_hold' || custStatus === 'cancelled') { healthLabel = 'On Hold'; healthColor = 'text-red-400 bg-red-500/10'; }
    else if (!custStatus || custStatus === 'awaiting_response') { healthLabel = 'Awaiting Response'; healthColor = 'text-blue-400 bg-blue-500/10'; }
    else { healthLabel = 'Active'; healthColor = 'text-green-400 bg-green-500/10'; }

    // Status labels
    const statusLabels = { awaiting_response:'Awaiting Response', under_review:'Under Review', technical_discussion:'Technical Discussion', commercial_negotiation:'Commercial Negotiation', price_revision_requested:'Price Revision Requested', on_hold:'On Hold', cancelled:'Cancelled', po_received:'PO Received', negotiation:'Negotiation', customer_evaluation:'Customer Evaluation', po_expected:'PO Expected' };
    const custStatusLabel = statusLabels[custStatus] || custStatus || 'Not Set';

    // Decision banner
    let bannerHtml = '';
    if (custStatus === 'po_received') {
      bannerHtml = '<div class="mt-4 p-3 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center gap-2"><span class="text-green-400 text-sm font-semibold">✓ PO Received — Ready to mark as WON</span></div>';
    } else if (daysSubmitted > 30 && !custStatus) {
      bannerHtml = '<div class="mt-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center gap-2"><span class="text-amber-400 text-xs">⚠ No customer response recorded in ' + daysSubmitted + ' days. Follow up recommended.</span></div>';
    }

    // Action buttons (BD only)
    let actionsHtml = '';
    if (canUpload) {
      actionsHtml = `<div class="mt-4 flex items-center gap-2 flex-wrap">
        <button type="button" class="px-3 py-2 bg-primary text-white text-[11px] font-semibold rounded-lg hover:bg-primary/90 transition-colors" onclick="window._qsShowActivityModal()">+ Add Timeline Activity</button>
        <button type="button" class="px-3 py-2 bg-surface-elevated border border-border text-text-primary text-[11px] font-medium rounded-lg hover:bg-surface-card transition-colors" onclick="window._qsShowUploadModal('communication')">📎 Upload Communication</button>
        <button type="button" class="px-3 py-2 bg-purple-500/10 border border-purple-500/30 text-purple-400 text-[11px] font-semibold rounded-lg hover:bg-purple-500/20 transition-colors" onclick="window._qsShowRevisionModal()">🔄 Create Quote Revision</button>
        <button type="button" class="px-3 py-2 bg-success/10 border border-success/30 text-success text-[11px] font-semibold rounded-lg hover:bg-success/20 transition-colors" onclick="document.querySelector('input[name=qs-decision][value=won]')?.click();document.getElementById('qs-won-form')?.scrollIntoView({behavior:'smooth'})">✓ Mark Won</button>
        <button type="button" class="px-3 py-2 bg-danger/10 border border-danger/30 text-danger text-[11px] font-semibold rounded-lg hover:bg-danger/20 transition-colors" onclick="document.querySelector('input[name=qs-decision][value=lost]')?.click();document.getElementById('qs-lost-form')?.scrollIntoView({behavior:'smooth'})">✗ Mark Lost</button>
      </div>`;
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl p-5 mb-4">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-lg font-bold text-text-primary">RFQ Closure — Commercial Decision</h2>
          <p class="text-xs text-text-muted mt-0.5">Business Development owns this stage. Record the final outcome.</p>
        </div>
        <span class="px-3 py-1 rounded-full text-[11px] font-semibold ${healthColor} border border-current/20">${esc(healthLabel)}</span>
      </div>
      <dl class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Customer Status</dt>
          <dd class="text-xs font-semibold text-text-primary mt-0.5">${esc(custStatusLabel)}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Quote Value</dt>
          <dd class="text-sm font-bold text-text-primary mt-0.5">${fmtCurrency(quoteValue)}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Win Probability</dt>
          <dd class="text-sm font-bold text-text-primary mt-0.5">${curWinProb ? curWinProb + '%' : '—'}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Days Since Submission</dt>
          <dd class="text-sm font-bold text-text-primary mt-0.5">${daysSubmitted}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Expected Award Date</dt>
          <dd class="text-xs font-medium text-text-primary mt-0.5">${fmtDateShort(awardDate)}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Next Follow-up</dt>
          <dd class="text-xs font-medium text-text-primary mt-0.5">${fmtDateShort(nextFollowup)}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Total Revisions</dt>
          <dd class="text-sm font-bold text-text-primary mt-0.5">R${revisions.length}</dd>
        </div>
        <div class="bg-surface-elevated rounded-lg p-3">
          <dt class="text-[10px] text-text-muted uppercase">Latest Interaction</dt>
          <dd class="text-xs font-medium text-text-primary mt-0.5">${timeline.length > 0 ? fmtDateShort(timeline[0]?.date) : '—'}</dd>
        </div>
      </dl>
      ${bannerHtml}
      ${actionsHtml}
    </div>`;
  }



  // ==========================================================
  // SECTION: Customer Response Summary
  // ==========================================================
  function renderCustomerResponseSummary() {
    // Use persisted values from API, fallback to page data attributes
    const rs = responseSummary || {};
    const statusVal = rs.customer_response_status || '';
    const awardDate = rs.expected_award_date || expectedAwardDate || '';
    const decisionDate = rs.customer_decision_date || '';
    const lastContact = rs.last_customer_contact_date || '';
    const nextFollowup = rs.next_followup_date || '';
    const winProb = rs.win_probability ?? winProbability ?? '';
    const updatedAt = rs.updated_at || '';
    const updatedBy = rs.updated_by || '';

    const statusOptions = [
      { value: '', label: 'Select Status' },
      { value: 'awaiting_response', label: 'Awaiting Response' },
      { value: 'under_review', label: 'Under Review' },
      { value: 'technical_discussion', label: 'Technical Discussion' },
      { value: 'commercial_negotiation', label: 'Commercial Negotiation' },
      { value: 'price_revision_requested', label: 'Price Revision Requested' },
      { value: 'on_hold', label: 'On Hold' },
      { value: 'cancelled', label: 'Cancelled' },
      { value: 'po_received', label: 'Purchase Order Received' },
    ];
    const optionsHtml = statusOptions.map(o => `<option value="${o.value}" ${statusVal === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('');

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('crs')">
        <div class="flex items-center gap-2">
          <svg id="qscrs-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">Customer Response Summary</h3>
          ${statusVal ? '<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">' + esc(statusOptions.find(o=>o.value===statusVal)?.label || statusVal) + '</span>' : ''}
        </div>
        ${updatedAt ? '<span class="text-[10px] text-text-muted">Last updated: ' + fmtDateShort(updatedAt) + (updatedBy ? ' by ' + esc(updatedBy) : '') + '</span>' : '<span class="text-[10px] text-text-muted">Track customer status</span>'}
      </div>
      <div id="qscrs-body" class="p-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Customer Response Status *</label>
            <select id="qs-response-status" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''}>
              ${optionsHtml}
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Expected Award Date</label>
            <input type="date" id="qs-expected-award" value="${fmtDateInput(awardDate)}" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''} />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Actual Customer Decision Date</label>
            <input type="date" id="qs-decision-date" value="${fmtDateInput(decisionDate)}" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''} />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Last Customer Contact Date</label>
            <input type="date" id="qs-last-contact" value="${fmtDateInput(lastContact)}" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''} />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Next Follow-up Date</label>
            <input type="date" id="qs-next-followup" value="${fmtDateInput(nextFollowup)}" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''} />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Win Probability (0-100%)</label>
            <input type="number" id="qs-win-prob" min="0" max="100" value="${winProb}" placeholder="e.g. 75" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" ${!canUpload ? 'disabled' : ''} />
          </div>
        </div>
        ${canUpload ? '<div class="mt-3 flex items-center justify-between"><span class="text-[10px] text-text-muted">Save as many times as needed. Each update is tracked in the audit trail.</span><button type="button" id="qs-save-response-btn" class="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 transition-colors">Save Response Summary</button></div>' : ''}
      </div>
    </div>`;
  }



  // ==========================================================
  // SECTION: Customer Communication (Document Upload)
  // ==========================================================
  function renderCustomerCommunication() {
    const docs = archiveData?.customer_communication || [];
    let docRows = '';
    if (docs.length === 0) {
      docRows = '<p class="text-xs text-text-muted text-center py-4">No customer communication documents uploaded yet.</p>';
    } else {
      docRows = '<div class="divide-y divide-border/30">';
      for (const doc of docs) {
        docRows += `<div class="py-2.5 flex items-center justify-between">
          <div class="min-w-0 flex-1 mr-3">
            <p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>
            <p class="text-[10px] text-text-muted mt-0.5">${esc(doc.uploader_name||'Unknown')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · <span class="italic">'+esc(doc.remarks)+'</span>' : ''}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <a href="${DOC_URL}/${doc.id}" target="_blank" class="text-[11px] text-primary hover:underline">Preview</a>
            <a href="${DOC_URL}/${doc.id}?download=1" class="text-[11px] text-primary hover:underline">Download</a>
            ${canUpload ? '<button type="button" class="text-[11px] text-danger hover:underline qs-delete-doc" data-doc-id="'+doc.id+'">Delete</button>' : ''}
          </div>
        </div>`;
      }
      docRows += '</div>';
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('comm')">
        <div class="flex items-center gap-2">
          <svg id="qscomm-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">Customer Communication</h3>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${docs.length}</span>
        </div>
        <span class="text-[10px] text-text-muted">Customer emails, POs, LOIs, MOMs</span>
      </div>
      <div id="qscomm-body" class="px-4 py-3">
        <p class="text-[10px] text-text-muted mb-2">Customer emails, POs, LOIs, meeting MOMs, price revision requests, commercial agreements.</p>
        ${docRows}
      </div>
    </div>`;
  }



  // ==========================================================
  // SECTION: Commercial Notes
  // ==========================================================
  function renderCommercialNotes() {
    let notesHtml = '';
    if (notes.length === 0) {
      notesHtml = '<p class="text-xs text-text-muted text-center py-4">No commercial notes yet.</p>';
    } else {
      notesHtml = '<div class="space-y-2 max-h-64 overflow-y-auto">';
      for (const note of notes) {
        notesHtml += `<div class="bg-surface-elevated rounded-lg p-3">
          <p class="text-xs text-text-primary whitespace-pre-wrap">${esc(note.content)}</p>
          <p class="text-[10px] text-text-muted mt-1.5">${esc(note.user_name||'Unknown')} · ${esc(note.department||'')} · ${fmtDate(note.created_at)}</p>
        </div>`;
      }
      notesHtml += '</div>';
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('notes')">
        <div class="flex items-center gap-2">
          <svg id="qsnotes-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">Commercial Notes</h3>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${notes.length}</span>
        </div>
        <span class="text-[10px] text-text-muted">Internal BD notes</span>
      </div>
      <div id="qsnotes-body" class="px-4 py-3">
        <p class="text-[10px] text-text-muted mb-2">Customer feedback, negotiation summary, pricing discussion, competitor info, technical concerns, future opportunity.</p>
        ${canUpload ? `
        <div class="mb-3">
          <textarea id="qs-note-input" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Add a commercial note..."></textarea>
          <div class="flex justify-end mt-1.5">
            <button type="button" id="qs-add-note-btn" class="px-3 py-1.5 bg-primary text-white text-[10px] font-semibold rounded-lg hover:bg-primary/90 transition-colors">Add Note</button>
          </div>
        </div>` : ''}
        ${notesHtml}
      </div>
    </div>`;
  }



  // ==========================================================
  // SECTION: RFQ Activity Timeline (Unified)
  // ==========================================================
  function renderFollowupTimeline() {
    // Merge system activities from DB + local manual entries, sort newest first
    const allActivity = [...timeline];
    // Add quote submitted as first system event
    if (quoteSubmittedAt) {
      allActivity.push({ type: 'quote_submitted', date: quoteSubmittedAt, user: archiveData?.submission_info?.submitted_by || '', remarks: 'Quotation submitted to customer', category: 'system' });
    }
    // Sort newest first
    allActivity.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    // Filter state
    const filterBtns = `
      <div class="flex items-center gap-1 flex-wrap mb-3">
        <button type="button" class="qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-primary/15 text-primary border border-primary/30" data-filter="all">All</button>
        <button type="button" class="qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-surface-elevated text-text-muted border border-border hover:border-primary/30" data-filter="system">System</button>
        <button type="button" class="qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-surface-elevated text-text-muted border border-border hover:border-primary/30" data-filter="customer">Customer</button>
        <button type="button" class="qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-surface-elevated text-text-muted border border-border hover:border-primary/30" data-filter="internal">Internal</button>
      </div>`;

    let timelineHtml = '';
    if (allActivity.length === 0) {
      timelineHtml = '<p class="text-xs text-text-muted text-center py-4">No activity recorded yet. Activities will appear here as the RFQ progresses.</p>';
    } else {
      timelineHtml = '<div class="relative pl-6 space-y-3 max-h-96 overflow-y-auto" id="qs-timeline-list">';
      timelineHtml += '<div class="absolute left-2 top-0 bottom-0 w-px bg-border"></div>';
      for (const item of allActivity) {
        const icon = getTimelineIcon(item.type);
        const cat = item.category || categorize(item.type);
        timelineHtml += `<div class="relative qs-tl-item" data-cat="${cat}">
          <div class="absolute -left-6 top-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[8px] ${icon.bg}">${icon.symbol}</div>
          <div class="bg-surface-elevated rounded-lg px-3 py-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-surface-card text-text-muted font-medium shrink-0">${esc(getTypeLabel(item.type))}</span>
                <span class="text-xs font-medium text-text-primary truncate">${esc(item.title || item.remarks || '')}</span>
              </div>
              <span class="text-[10px] text-text-muted whitespace-nowrap shrink-0">${fmtDate(item.date)}</span>
            </div>
            ${item.description ? '<p class="text-[10px] text-text-muted mt-1">' + esc(item.description) + '</p>' : ''}
            <p class="text-[10px] text-text-muted mt-1">${esc(item.user || 'System')}</p>
          </div>
        </div>`;
      }
      timelineHtml += '</div>';
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('timeline')">
        <div class="flex items-center gap-2">
          <svg id="qstimeline-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">RFQ Activity Timeline</h3>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${allActivity.length}</span>
        </div>
        ${canUpload ? '' : ''}
      </div>
      <div id="qstimeline-body" class="px-4 py-3">
        ${filterBtns}
        ${timelineHtml}
      </div>
    </div>`;
  }

  function categorize(type) {
    const systemTypes = ['quote_submitted', 'status_update', 'response_summary_updated', 'won', 'lost', 'management_approved', 'quote_revision'];
    const customerTypes = ['call', 'customer_call', 'customer_visit', 'email', 'email_sent', 'email_received', 'whatsapp', 'meeting', 'teams_meeting', 'po_received', 'revision_requested'];
    const internalTypes = ['note', 'internal_discussion', 'reminder', 'reminder_sent', 'followup'];
    if (systemTypes.includes(type)) return 'system';
    if (customerTypes.includes(type)) return 'customer';
    if (internalTypes.includes(type)) return 'internal';
    return 'system';
  }

  function getTypeLabel(type) {
    const labels = {
      quote_submitted: 'Quote Submitted',
      status_update: 'Status Update',
      response_summary_updated: 'Summary Updated',
      won: 'Won',
      lost: 'Lost',
      management_approved: 'Mgmt Approved',
      quote_revision: 'Revision',
      call: 'Phone Call',
      customer_call: 'Customer Call',
      customer_visit: 'Customer Visit',
      email: 'Email',
      email_sent: 'Email Sent',
      email_received: 'Email Received',
      whatsapp: 'WhatsApp',
      meeting: 'Meeting',
      teams_meeting: 'Teams Meeting',
      po_received: 'PO Received',
      revision_requested: 'Revision Requested',
      revised_quote: 'Revised Quote',
      reminder_sent: 'Reminder',
      reminder: 'Reminder',
      followup: 'Follow-up',
      note: 'Note',
      internal_discussion: 'Internal',
      commercial_discussion: 'Commercial',
      technical_discussion: 'Technical',
      negotiation: 'Negotiation',
      other: 'Other',
    };
    return labels[type] || type.replace(/_/g, ' ');
  }

  function getTimelineIcon(type) {
    const icons = {
      quote_submitted: { symbol: '📤', bg: 'bg-teal-500/20' },
      status_update: { symbol: '📊', bg: 'bg-blue-500/20' },
      response_summary_updated: { symbol: '📊', bg: 'bg-blue-500/20' },
      won: { symbol: '🏆', bg: 'bg-green-500/20' },
      lost: { symbol: '✗', bg: 'bg-red-500/20' },
      management_approved: { symbol: '✓', bg: 'bg-green-500/20' },
      quote_revision: { symbol: '🔄', bg: 'bg-purple-500/20' },
      call: { symbol: '📞', bg: 'bg-blue-500/20' },
      customer_call: { symbol: '📞', bg: 'bg-blue-500/20' },
      customer_visit: { symbol: '🏢', bg: 'bg-indigo-500/20' },
      email: { symbol: '📧', bg: 'bg-sky-500/20' },
      email_sent: { symbol: '📧', bg: 'bg-sky-500/20' },
      email_received: { symbol: '📨', bg: 'bg-sky-500/20' },
      whatsapp: { symbol: '💬', bg: 'bg-green-500/20' },
      meeting: { symbol: '🤝', bg: 'bg-blue-500/20' },
      teams_meeting: { symbol: '🖥️', bg: 'bg-indigo-500/20' },
      po_received: { symbol: '✅', bg: 'bg-green-500/20' },
      revision_requested: { symbol: '📝', bg: 'bg-purple-500/20' },
      revised_quote: { symbol: '📋', bg: 'bg-indigo-500/20' },
      reminder_sent: { symbol: '🔔', bg: 'bg-amber-500/20' },
      reminder: { symbol: '🔔', bg: 'bg-amber-500/20' },
      followup: { symbol: '↩️', bg: 'bg-amber-500/20' },
      note: { symbol: '📝', bg: 'bg-slate-500/20' },
      internal_discussion: { symbol: '💭', bg: 'bg-slate-500/20' },
      commercial_discussion: { symbol: '💰', bg: 'bg-amber-500/20' },
      technical_discussion: { symbol: '⚙️', bg: 'bg-cyan-500/20' },
      negotiation: { symbol: '🤝', bg: 'bg-orange-500/20' },
      other: { symbol: '●', bg: 'bg-surface-elevated' },
    };
    return icons[type] || { symbol: '●', bg: 'bg-surface-elevated' };
  }



  // ==========================================================
  // SECTION: Quote Revision History
  // ==========================================================
  function renderQuoteRevisionHistory() {
    let revisionsHtml = '';
    if (revisions.length === 0) {
      revisionsHtml = '<p class="text-xs text-text-muted text-center py-4">No quote revisions yet. Revisions are created when the customer requests a price change.</p>';
    } else {
      revisionsHtml = '<div class="space-y-2 max-h-80 overflow-y-auto">';
      for (const rev of revisions) {
        const valueDiff = rev.previous_value && rev.quote_value ? rev.quote_value - rev.previous_value : null;
        const diffLabel = valueDiff != null ? (valueDiff > 0 ? `<span class="text-green-400">+${fmtCurrency(Math.abs(valueDiff))}</span>` : valueDiff < 0 ? `<span class="text-red-400">-${fmtCurrency(Math.abs(valueDiff))}</span>` : '<span class="text-text-muted">No change</span>') : '';
        const pctChange = rev.previous_value && valueDiff ? ((valueDiff / rev.previous_value) * 100).toFixed(1) : null;
        const pctLabel = pctChange != null ? ` (${Number(pctChange) > 0 ? '+' : ''}${pctChange}%)` : '';

        revisionsHtml += `<div class="bg-surface-elevated rounded-lg p-3 border border-border/30">
          <div class="flex items-center justify-between mb-1.5">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">R${rev.revision_number}</span>
              <span class="text-xs font-semibold text-text-primary">${rev.currency || currency} ${Number(rev.quote_value).toLocaleString('en-IN')}</span>
              ${diffLabel ? '<span class="text-[10px]">' + diffLabel + pctLabel + '</span>' : ''}
            </div>
            <span class="text-[10px] text-text-muted">${fmtDate(rev.created_at)}</span>
          </div>
          <div class="space-y-1">
            <p class="text-[10px] text-text-muted"><span class="font-medium text-text-primary">Reason:</span> ${esc(rev.reason || '—')}</p>
            ${rev.changes_summary ? '<p class="text-[10px] text-text-muted"><span class="font-medium text-text-primary">Changes:</span> ' + esc(rev.changes_summary) + '</p>' : ''}
            ${rev.remarks ? '<p class="text-[10px] text-text-muted italic">' + esc(rev.remarks) + '</p>' : ''}
          </div>
          <p class="text-[10px] text-text-muted mt-1.5">By ${esc(rev.created_by_name || rev.created_by_email || 'Unknown')}${rev.previous_value ? ' · Previous: ' + (rev.currency || currency) + ' ' + Number(rev.previous_value).toLocaleString('en-IN') : ''}</p>
        </div>`;
      }
      revisionsHtml += '</div>';
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('revisions')">
        <div class="flex items-center gap-2">
          <svg id="qsrevisions-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">Quote Revision History</h3>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400 font-medium">${revisions.length}</span>
        </div>
        ${canUpload ? '' : ''}
      </div>
      <div id="qsrevisions-body" class="px-4 py-3">
        ${revisionsHtml}
      </div>
    </div>`;
  }



  // ==========================================================
  // SECTION: Final Commercial Decision (Won / Lost)
  // ==========================================================
  function renderFinalDecision() {
    // Hidden entirely for read-only (Management) users
    if (accessLevel === 'read_only') {
      return '';
    }

    if (!canUpload) {
      return `
      <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4 opacity-60">
        <div class="px-4 py-3 border-b border-border/30">
          <h3 class="text-sm font-semibold text-text-primary">Final Commercial Decision</h3>
          <p class="text-[10px] text-text-muted mt-0.5">Only Business Development can mark the final outcome.</p>
        </div>
      </div>`;
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30">
        <h3 class="text-sm font-semibold text-text-primary">Final Commercial Decision</h3>
        <p class="text-[10px] text-text-muted mt-0.5">Select the final outcome for this RFQ.</p>
      </div>
      <div class="p-4">
        <!-- Decision Radio Buttons -->
        <div class="flex items-center gap-6 mb-4">
          <label class="flex items-center gap-2 cursor-pointer group">
            <input type="radio" name="qs-decision" value="won" class="w-4 h-4 text-success focus:ring-success" />
            <span class="text-sm font-semibold text-success group-hover:underline">○ WON</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer group">
            <input type="radio" name="qs-decision" value="lost" class="w-4 h-4 text-danger focus:ring-danger" />
            <span class="text-sm font-semibold text-danger group-hover:underline">○ LOST</span>
          </label>
        </div>

        <!-- WON Form (hidden until selected) -->
        <div id="qs-won-form" class="hidden">
          <div class="border border-success/20 bg-success/5 rounded-xl p-4 space-y-4">
            <h4 class="text-xs font-bold text-success uppercase">Won — Purchase Order Details</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">PO Number *</label>
                <input type="text" id="qs-po-number" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" placeholder="e.g. PO-2027-001" required />
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">PO Date</label>
                <input type="date" id="qs-po-date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" />
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">PO Value *</label>
                <input type="number" id="qs-po-value" min="0" step="0.01" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" placeholder="Total PO value" required />
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Awarded Quantity</label>
                <input type="number" id="qs-awarded-qty" min="0" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" placeholder="Qty" />
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Currency</label>
                <select id="qs-won-currency" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success">
                  <option value="INR" ${currency==='INR'?'selected':''}>INR</option>
                  <option value="USD" ${currency==='USD'?'selected':''}>USD</option>
                  <option value="EUR" ${currency==='EUR'?'selected':''}>EUR</option>
                  <option value="GBP" ${currency==='GBP'?'selected':''}>GBP</option>
                  <option value="JPY" ${currency==='JPY'?'selected':''}>JPY</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Customer SOP Date</label>
                <input type="date" id="qs-sop-date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" />
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Expected Annual Business</label>
                <input type="number" id="qs-annual-biz" min="0" step="0.01" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success" placeholder="Annual revenue" />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks</label>
                <textarea id="qs-won-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-success resize-none" placeholder="Any remarks about the win..."></textarea>
              </div>
            </div>

            <!-- PO Document Upload -->
            <div class="border-t border-success/20 pt-3">
              <p class="text-[10px] font-semibold text-text-muted uppercase mb-2">PO Document Upload *</p>
              <p class="text-[10px] text-text-muted mb-2">Customer PO, LOI, Award Letter, Contract, Supply Agreement</p>
              <div id="qs-won-docs-list" class="space-y-1 mb-2"></div>
              <button type="button" id="qs-won-upload-btn" class="px-3 py-1.5 bg-success/10 border border-success/30 text-success text-[10px] font-semibold rounded-lg hover:bg-success/20 transition-colors" onclick="window._qsShowUploadModal('won_document')">+ Upload PO Document</button>
            </div>

            <!-- Confirmation -->
            <div class="border-t border-success/20 pt-3 flex items-center justify-between">
              <p class="text-[10px] text-text-muted">This will mark the RFQ as <strong class="text-success">WON</strong> and lock all fields.</p>
              <button type="button" id="qs-confirm-won-btn" class="px-5 py-2.5 bg-success text-white text-xs font-bold rounded-lg hover:bg-success/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" disabled>✓ Mark RFQ as WON</button>
            </div>
          </div>
        </div>

        <!-- LOST Form (hidden until selected) -->
        <div id="qs-lost-form" class="hidden">
          <div class="border border-danger/20 bg-danger/5 rounded-xl p-4 space-y-4">
            <h4 class="text-xs font-bold text-danger uppercase">Lost — Record Loss Details</h4>

            <!-- Loss Reason -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Loss Reason *</label>
                <select id="qs-loss-reason" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-danger" required>
                  <option value="">Select Reason</option>
                  <option value="price_too_high">Price Too High</option>
                  <option value="technical_rejection">Technical Rejection</option>
                  <option value="quality_concern">Quality Concern</option>
                  <option value="delivery_timeline">Delivery Timeline</option>
                  <option value="customer_cancelled">Customer Cancelled Project</option>
                  <option value="existing_supplier">Business Awarded to Existing Supplier</option>
                  <option value="competitor_selected">Competitor Selected</option>
                  <option value="no_response">No Response</option>
                  <option value="internal_decision">Internal Decision</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-medium text-text-muted mb-1">Loss Category</label>
                <select id="qs-loss-category" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-danger">
                  <option value="">Select Category</option>
                  <option value="commercial">Commercial</option>
                  <option value="technical">Technical</option>
                  <option value="relationship">Relationship</option>
                  <option value="timing">Timing</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <!-- Competitor Information -->
            <div class="border-t border-danger/20 pt-3">
              <p class="text-[10px] font-semibold text-text-muted uppercase mb-2">Competitor Information</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[10px] font-medium text-text-muted mb-1">Competitor Name</label>
                  <input type="text" id="qs-competitor-name" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-danger" placeholder="Winning competitor" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-text-muted mb-1">Awarded Price (optional)</label>
                  <input type="number" id="qs-competitor-price" min="0" step="0.01" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-danger" placeholder="Competitor price" />
                </div>
              </div>
            </div>

            <!-- Customer Feedback -->
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Customer Feedback *</label>
              <textarea id="qs-customer-feedback" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-danger resize-none" placeholder="Why did the customer not select us?" required></textarea>
            </div>

            <!-- Future Opportunity -->
            <div class="border-t border-danger/20 pt-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" id="qs-future-opp" class="w-4 h-4 text-primary focus:ring-primary rounded" />
                <span class="text-xs font-medium text-text-primary">Future Opportunity Exists</span>
              </label>
              <div id="qs-future-opp-fields" class="hidden mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[10px] font-medium text-text-muted mb-1">Expected Re-quote Date</label>
                  <input type="date" id="qs-requote-date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-text-muted mb-1">Follow-up Reminder Date</label>
                  <input type="date" id="qs-followup-reminder" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks</label>
                  <input type="text" id="qs-future-remarks" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" placeholder="Future opportunity notes" />
                </div>
              </div>
            </div>

            <!-- Supporting Documents -->
            <div class="border-t border-danger/20 pt-3">
              <p class="text-[10px] font-semibold text-text-muted uppercase mb-2">Supporting Documents</p>
              <p class="text-[10px] text-text-muted mb-2">Customer email, loss communication, feedback, meeting notes.</p>
              <div id="qs-lost-docs-list" class="space-y-1 mb-2"></div>
              <button type="button" id="qs-lost-upload-btn" class="px-3 py-1.5 bg-danger/10 border border-danger/30 text-danger text-[10px] font-semibold rounded-lg hover:bg-danger/20 transition-colors" onclick="window._qsShowUploadModal('lost_document')">+ Upload Document</button>
            </div>

            <!-- Confirmation -->
            <div class="border-t border-danger/20 pt-3 flex items-center justify-between">
              <p class="text-[10px] text-text-muted">This will mark the RFQ as <strong class="text-danger">LOST</strong> and lock all fields.</p>
              <button type="button" id="qs-confirm-lost-btn" class="px-5 py-2.5 bg-danger text-white text-xs font-bold rounded-lg hover:bg-danger/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" disabled>✗ Mark RFQ as LOST</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }



  // ==========================================================
  // SECTION: Read Only RFQ Archive
  // ==========================================================
  function renderArchive() {
    if (!archiveData) return '';
    const stages = archiveData.rfq_package || [];
    const totalDocs = archiveData.documents_summary?.total_documents || 0;
    const stagesWithDocs = stages.filter(s => s.documents.length > 0);
    let totalSize = 0;
    for (const stage of stages) { for (const doc of stage.documents) { totalSize += doc.file_size || 0; } }

    let stageRows = '';
    if (stagesWithDocs.length === 0) {
      stageRows = '<p class="text-xs text-text-muted text-center py-4">No documents archived yet.</p>';
    } else {
      stageRows = '<div class="space-y-1">';
      for (const stage of stagesWithDocs) {
        stageRows += `<details class="border border-border/50 rounded-lg overflow-hidden group/stage">
          <summary class="px-3 py-2 bg-surface-elevated flex items-center justify-between cursor-pointer list-none select-none hover:bg-surface-elevated/80 transition-colors">
            <span class="flex items-center gap-2">
              <svg class="w-3 h-3 text-text-muted transition-transform group-open/stage:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
              <span class="text-xs font-medium text-text-primary">${esc(stage.label)}</span>
              <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-green-500/10 text-green-400 font-medium">✓</span>
            </span>
            <span class="text-[10px] text-text-muted">${stage.documents.length} doc${stage.documents.length !== 1 ? 's' : ''}</span>
          </summary>
          <div class="border-t border-border/30 divide-y divide-border/30">`;
        for (const doc of stage.documents) {
          stageRows += `<div class="px-3 py-2 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors">
            <div class="min-w-0 flex-1 mr-3">
              <p class="text-xs font-medium truncate" title="${esc(doc.document_name||doc.original_name)}">${esc(doc.document_name||doc.original_name)}</p>
              <p class="text-[10px] text-text-muted mt-0.5">${esc(doc.uploader_name||'Unknown')} · ${fmtDate(doc.created_at)}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <a href="${DOC_URL}/${doc.id}" target="_blank" class="text-[11px] text-primary hover:underline">Preview</a>
              <a href="${DOC_URL}/${doc.id}?download=1" class="text-[11px] text-primary hover:underline">Download</a>
            </div>
          </div>`;
        }
        stageRows += '</div></details>';
      }
      stageRows += '</div>';
    }

    return `
    <div class="bg-surface-card border border-border rounded-xl overflow-hidden mb-4">
      <div class="px-4 py-3 border-b border-border/30 flex items-center justify-between cursor-pointer" onclick="window._qsToggle('archive')">
        <div class="flex items-center gap-2">
          <svg id="qsarchive-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          <svg class="w-4 h-4 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>
          <h3 class="text-sm font-semibold text-text-primary">RFQ Archive</h3>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-elevated text-text-muted">🔒 Read-Only</span>
        </div>
        <span class="text-[10px] text-text-muted">${totalDocs} docs · ${fmtSize(totalSize)}</span>
      </div>
      <div id="qsarchive-body" class="hidden px-4 py-3">
        <div class="flex items-center gap-4 flex-wrap text-[11px] mb-3">
          <span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Workflow Completed</span>
          <span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Documents Locked</span>
          <span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Read Only</span>
        </div>
        ${stageRows}
        <div class="mt-3 flex items-center gap-2">
          <button type="button" id="qs-download-all-btn" class="px-3 py-2 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
            Download Complete RFQ Package
          </button>
        </div>
      </div>
    </div>`;
  }



  // ==========================================================
  // MODALS: Upload & Activity
  // ==========================================================
  let uploadContext = ''; // 'communication', 'won_document', 'lost_document'

  window._qsShowUploadModal = function(ctx) {
    uploadContext = ctx;
    selectedFile = null;
    const modal = document.getElementById('qs-upload-modal');
    if (modal) { modal.classList.remove('hidden'); }
    const titleEl = document.getElementById('qs-upload-modal-title');
    if (titleEl) {
      const titles = { communication: 'Upload Customer Communication', won_document: 'Upload PO Document', lost_document: 'Upload Supporting Document' };
      titleEl.textContent = titles[ctx] || 'Upload Document';
    }
    const nameInput = document.getElementById('qs-upload-doc-name');
    if (nameInput) nameInput.value = '';
    const remarksInput = document.getElementById('qs-upload-remarks');
    if (remarksInput) remarksInput.value = '';
    const fileSelected = document.getElementById('qs-upload-file-selected');
    if (fileSelected) { fileSelected.textContent = ''; fileSelected.classList.add('hidden'); }
    const submitBtn = document.getElementById('qs-upload-submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    const errEl = document.getElementById('qs-upload-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
  };

  window._qsShowActivityModal = function() {
    const modal = document.getElementById('qs-activity-modal');
    if (modal) modal.classList.remove('hidden');
    const typeInput = document.getElementById('qs-activity-type');
    if (typeInput) typeInput.value = '';
    const titleInput = document.getElementById('qs-activity-title');
    if (titleInput) titleInput.value = '';
    const remarksInput = document.getElementById('qs-activity-remarks');
    if (remarksInput) remarksInput.value = '';
    const datetimeInput = document.getElementById('qs-activity-datetime');
    if (datetimeInput) datetimeInput.value = new Date().toISOString().slice(0, 16);
    const statusInput = document.getElementById('qs-activity-status');
    if (statusInput) statusInput.value = '';
    const awardInput = document.getElementById('qs-activity-award-date');
    if (awardInput) awardInput.value = '';
    const followupInput = document.getElementById('qs-activity-followup-date');
    if (followupInput) followupInput.value = '';
    const winProbInput = document.getElementById('qs-activity-win-prob');
    if (winProbInput) winProbInput.value = '';
  };

  window._qsShowRevisionModal = function() {
    const modal = document.getElementById('qs-revision-modal');
    if (modal) modal.classList.remove('hidden');
    const valInput = document.getElementById('qs-rev-quote-value');
    if (valInput) valInput.value = '';
    const currInput = document.getElementById('qs-rev-currency');
    if (currInput) currInput.value = currency || 'INR';
    const reasonInput = document.getElementById('qs-rev-reason');
    if (reasonInput) reasonInput.value = '';
    const changesInput = document.getElementById('qs-rev-changes');
    if (changesInput) changesInput.value = '';
    const remarksInput = document.getElementById('qs-rev-remarks');
    if (remarksInput) remarksInput.value = '';
    const errEl = document.getElementById('qs-revision-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    const submitBtn = document.getElementById('qs-revision-submit-btn');
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Create Revision R' + (revisions.length + 1); }
  };

  // Refresh the sidebar Activity Trail to reflect new activities
  async function refreshSidebarActivityTrail() {
    try {
      const res = await fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`);
      if (!res.ok) return;
      const data = await res.json();
      const activities = data.activities || [];
      const container = document.getElementById('sidebar-activity-trail');
      if (!container) return;

      let html = '<h2 class="text-xs font-semibold uppercase text-text-muted mb-2">Activity Trail</h2>';
      if (activities.length === 0) {
        html += '<p class="text-xs text-text-muted">No activity yet.</p>';
      } else {
        html += '<div><div class="space-y-2">';
        const shown = activities.slice(0, 5);
        for (const a of shown) {
          const dotClass = a.type === 'field_changed' ? 'bg-warning' : a.type === 'note_added' ? 'bg-cyan-400' : a.type === 'attachment_uploaded' || a.type === 'attachment_deleted' ? 'bg-purple-400' : 'bg-primary';
          const dt = a.created_at ? new Date(a.created_at.includes('Z') ? a.created_at : a.created_at + 'Z') : new Date();
          const dateStr = dt.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
          const timeStr = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
          html += `<div class="flex gap-2 text-xs"><div class="flex flex-col items-center"><div class="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${dotClass}"></div><div class="w-px h-full bg-border mt-1"></div></div><div class="pb-2"><p class="text-text leading-relaxed text-[11px]">${esc(a.description || '')}</p><p class="text-text-muted text-[10px] mt-0.5">${dateStr} ${timeStr}</p></div></div>`;
        }
        html += '</div>';
        if (activities.length > 5) {
          html += `<button type="button" id="btn-view-full-timeline" class="mt-3 w-full px-3 py-2 bg-surface-elevated hover:bg-surface-card border border-border text-text-muted rounded-lg text-xs font-medium transition-colors text-center">View Full Timeline (${activities.length} entries)</button>`;
        }
        html += '</div>';
      }
      container.innerHTML = html;
    } catch (e) { /* non-critical */ }
  }

  window._qsToggle = function(id) {
    const body = document.getElementById('qs' + id + '-body');
    const chevron = document.getElementById('qs' + id + '-chevron');
    if (body) body.classList.toggle('hidden');
    if (chevron) {
      const isHidden = body && body.classList.contains('hidden');
      chevron.style.transform = isHidden ? 'rotate(0deg)' : 'rotate(90deg)';
    }
  };

  // Render modals (appended after main content)
  function getModalsHtml() {
    return `
    <!-- Upload Modal -->
    <div id="qs-upload-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
          <h4 id="qs-upload-modal-title" class="text-sm font-semibold text-text-primary">Upload Document</h4>
          <button type="button" id="qs-upload-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
        </div>
        <form id="qs-upload-form" class="p-4 space-y-3">
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Document Name *</label>
            <input id="qs-upload-doc-name" type="text" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary" placeholder="e.g. Customer PO, Meeting MOM" required />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">File *</label>
            <div id="qs-upload-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
              <p class="text-xs text-text-muted">Drag & drop or click to select file</p>
              <p class="text-[10px] text-text-muted mt-1">Max 50 MB · PDF, Office, CAD, Images, Archives, Email</p>
            </div>
            <input id="qs-upload-file-input" type="file" class="hidden" />
            <p id="qs-upload-file-selected" class="hidden text-[10px] text-success mt-1"></p>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks (optional)</label>
            <textarea id="qs-upload-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Any notes..."></textarea>
          </div>
          <p id="qs-upload-error" class="hidden text-danger text-xs"></p>
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" id="qs-upload-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
            <button type="submit" id="qs-upload-submit-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-40" disabled>Upload</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Activity Modal -->
    <div id="qs-activity-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-surface-card border border-border rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border/30 sticky top-0 bg-surface-card z-10">
          <h4 class="text-sm font-semibold text-text-primary">Add Timeline Activity</h4>
          <button type="button" id="qs-activity-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
        </div>
        <div class="p-4 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Activity Type *</label>
              <select id="qs-activity-type" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary">
                <option value="">Select Type</option>
                <optgroup label="Customer Communication">
                  <option value="customer_call">Customer Call</option>
                  <option value="customer_visit">Customer Visit</option>
                  <option value="teams_meeting">Teams Meeting</option>
                  <option value="email_sent">Email Sent</option>
                  <option value="email_received">Email Received</option>
                  <option value="whatsapp">WhatsApp</option>
                </optgroup>
                <optgroup label="Commercial">
                  <option value="commercial_discussion">Commercial Discussion</option>
                  <option value="technical_discussion">Technical Discussion</option>
                  <option value="negotiation">Negotiation</option>
                </optgroup>
                <optgroup label="Follow-up">
                  <option value="reminder">Reminder Sent</option>
                  <option value="followup">Follow-up</option>
                </optgroup>
                <optgroup label="Workflow">
                  <option value="revision_requested">Customer Requested Revision</option>
                  <option value="revised_quote">Revised Quote Submitted</option>
                  <option value="po_received">PO Received</option>
                </optgroup>
                <optgroup label="Other">
                  <option value="internal_discussion">Internal Discussion</option>
                  <option value="other">Other</option>
                </optgroup>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Customer Status <span class="opacity-60">(optional)</span></label>
              <select id="qs-activity-status" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary">
                <option value="">No Change</option>
                <option value="awaiting_response">Awaiting Customer Response</option>
                <option value="technical_discussion">Technical Discussion</option>
                <option value="commercial_negotiation">Commercial Discussion</option>
                <option value="negotiation">Negotiation</option>
                <option value="price_revision_requested">Price Revision Requested</option>
                <option value="customer_evaluation">Customer Evaluation</option>
                <option value="po_expected">PO Expected</option>
                <option value="po_received">PO Received</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Short Title *</label>
            <input type="text" id="qs-activity-title" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary" placeholder="e.g. Discussed delivery schedule with procurement" />
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Detailed Notes</label>
            <textarea id="qs-activity-remarks" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Additional details about this activity..."></textarea>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Activity Date & Time</label>
              <input type="datetime-local" id="qs-activity-datetime" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Expected Award Date</label>
              <input type="date" id="qs-activity-award-date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Next Follow-up Date</label>
              <input type="date" id="qs-activity-followup-date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" />
            </div>
          </div>
          <div class="w-1/3">
            <label class="block text-[10px] font-medium text-text-muted mb-1">Win Probability %</label>
            <input type="number" id="qs-activity-win-prob" min="0" max="100" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-primary" placeholder="e.g. 60" />
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-border/30">
            <button type="button" id="qs-activity-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
            <button type="button" id="qs-activity-submit-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors">Add Activity</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Won Confirmation Modal -->
    <div id="qs-won-confirm-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
          <h4 class="text-sm font-semibold text-success">✓ Confirm RFQ Won</h4>
          <button type="button" id="qs-won-confirm-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
        </div>
        <div class="p-4 space-y-3">
          <p class="text-xs text-text-primary">Are you sure you want to mark this RFQ as <strong class="text-success">WON</strong>?</p>
          <div id="qs-won-confirm-summary" class="bg-success/5 border border-success/20 rounded-lg p-3 space-y-1"></div>
          <p class="text-[10px] text-text-muted">This action will permanently close the RFQ. Use RFQ Revisions for future changes.</p>
          <p id="qs-won-confirm-error" class="hidden text-danger text-xs"></p>
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" id="qs-won-confirm-cancel" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
            <button type="button" id="qs-won-confirm-submit" class="px-4 py-2 rounded-lg text-xs font-semibold bg-success text-white hover:bg-success/90 transition-colors">Confirm — Mark WON</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Lost Confirmation Modal -->
    <div id="qs-lost-confirm-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
          <h4 class="text-sm font-semibold text-danger">✗ Confirm RFQ Lost</h4>
          <button type="button" id="qs-lost-confirm-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
        </div>
        <div class="p-4 space-y-3">
          <p class="text-xs text-text-primary">Are you sure you want to mark this RFQ as <strong class="text-danger">LOST</strong>?</p>
          <div id="qs-lost-confirm-summary" class="bg-danger/5 border border-danger/20 rounded-lg p-3 space-y-1"></div>
          <p class="text-[10px] text-text-muted">This action will permanently close the RFQ. Use RFQ Revisions for future changes.</p>
          <p id="qs-lost-confirm-error" class="hidden text-danger text-xs"></p>
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" id="qs-lost-confirm-cancel" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
            <button type="button" id="qs-lost-confirm-submit" class="px-4 py-2 rounded-lg text-xs font-semibold bg-danger text-white hover:bg-danger/90 transition-colors">Confirm — Mark LOST</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Quote Revision Modal -->
    <div id="qs-revision-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-surface-card border border-border rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border/30 sticky top-0 bg-surface-card z-10">
          <div>
            <h4 class="text-sm font-semibold text-text-primary">🔄 Create Quote Revision</h4>
            <p class="text-[10px] text-text-muted mt-0.5">Record a price revision after customer negotiation</p>
          </div>
          <button type="button" id="qs-revision-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
        </div>
        <div class="p-4 space-y-3">
          <div class="bg-purple-500/5 border border-purple-500/20 rounded-lg p-3 mb-2">
            <p class="text-[10px] text-purple-300 font-medium">Current Quote Value: <span class="font-bold text-purple-400">${fmtCurrency(quoteValue)}</span></p>
            <p class="text-[10px] text-text-muted mt-0.5">This will be revision R${revisions.length + 1}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">New Quote Value *</label>
              <input type="number" id="qs-rev-quote-value" min="0" step="0.01" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-purple-500" placeholder="e.g. 150000" required />
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Currency</label>
              <select id="qs-rev-currency" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-purple-500">
                <option value="INR" ${currency==='INR'?'selected':''}>INR</option>
                <option value="USD" ${currency==='USD'?'selected':''}>USD</option>
                <option value="EUR" ${currency==='EUR'?'selected':''}>EUR</option>
                <option value="GBP" ${currency==='GBP'?'selected':''}>GBP</option>
                <option value="JPY" ${currency==='JPY'?'selected':''}>JPY</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Reason for Revision *</label>
            <select id="qs-rev-reason" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-purple-500">
              <option value="">Select Reason</option>
              <option value="Customer requested price reduction">Customer requested price reduction</option>
              <option value="Volume increase - revised pricing">Volume increase - revised pricing</option>
              <option value="Volume decrease - revised pricing">Volume decrease - revised pricing</option>
              <option value="Scope change by customer">Scope change by customer</option>
              <option value="Material cost change">Material cost change</option>
              <option value="Design revision">Design revision</option>
              <option value="Tooling cost adjustment">Tooling cost adjustment</option>
              <option value="Competitive pricing alignment">Competitive pricing alignment</option>
              <option value="Payment terms negotiation">Payment terms negotiation</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Changes Summary</label>
            <textarea id="qs-rev-changes" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-purple-500 resize-none" placeholder="e.g. Reduced material cost by 5%, adjusted tooling amortization..."></textarea>
          </div>
          <div>
            <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks (optional)</label>
            <textarea id="qs-rev-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-purple-500 resize-none" placeholder="Internal notes about this revision..."></textarea>
          </div>
          <p id="qs-revision-error" class="hidden text-danger text-xs"></p>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-border/30">
            <button type="button" id="qs-revision-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
            <button type="button" id="qs-revision-submit-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 transition-colors">Create Revision R${revisions.length + 1}</button>
          </div>
        </div>
      </div>
    </div>`;
  }



  // ==========================================================
  // EVENT LISTENERS
  // ==========================================================
  function attachAllListeners() {
    // Append modals to body (outside section to avoid z-index issues)
    let modalsContainer = document.getElementById('qs-modals-container');
    if (!modalsContainer) {
      modalsContainer = document.createElement('div');
      modalsContainer.id = 'qs-modals-container';
      document.body.appendChild(modalsContainer);
    }
    modalsContainer.innerHTML = getModalsHtml();

    // --- Decision radio buttons ---
    const radios = document.querySelectorAll('input[name="qs-decision"]');
    radios.forEach(r => r.addEventListener('change', function() {
      const wonForm = document.getElementById('qs-won-form');
      const lostForm = document.getElementById('qs-lost-form');
      if (this.value === 'won') {
        wonForm && wonForm.classList.remove('hidden');
        lostForm && lostForm.classList.add('hidden');
      } else {
        wonForm && wonForm.classList.add('hidden');
        lostForm && lostForm.classList.remove('hidden');
      }
      validateDecisionForms();
    }));

    // --- Won form validation ---
    const wonInputs = ['qs-po-number', 'qs-po-value'];
    wonInputs.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', validateDecisionForms);
    });

    // --- Lost form validation ---
    const lostInputs = ['qs-loss-reason', 'qs-customer-feedback'];
    lostInputs.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', validateDecisionForms);
      if (el) el.addEventListener('change', validateDecisionForms);
    });

    // --- Future opportunity checkbox ---
    const futureOpp = document.getElementById('qs-future-opp');
    if (futureOpp) {
      futureOpp.addEventListener('change', function() {
        const fields = document.getElementById('qs-future-opp-fields');
        if (fields) fields.classList.toggle('hidden', !this.checked);
      });
    }

    // --- Confirm WON button ---
    const confirmWonBtn = document.getElementById('qs-confirm-won-btn');
    if (confirmWonBtn) confirmWonBtn.addEventListener('click', showWonConfirmation);

    // --- Confirm LOST button ---
    const confirmLostBtn = document.getElementById('qs-confirm-lost-btn');
    if (confirmLostBtn) confirmLostBtn.addEventListener('click', showLostConfirmation);

    // --- Won confirm modal ---
    const wonConfirmSubmit = document.getElementById('qs-won-confirm-submit');
    if (wonConfirmSubmit) wonConfirmSubmit.addEventListener('click', submitWon);
    const wonConfirmClose = document.getElementById('qs-won-confirm-close');
    if (wonConfirmClose) wonConfirmClose.addEventListener('click', () => document.getElementById('qs-won-confirm-modal').classList.add('hidden'));
    const wonConfirmCancel = document.getElementById('qs-won-confirm-cancel');
    if (wonConfirmCancel) wonConfirmCancel.addEventListener('click', () => document.getElementById('qs-won-confirm-modal').classList.add('hidden'));

    // --- Lost confirm modal ---
    const lostConfirmSubmit = document.getElementById('qs-lost-confirm-submit');
    if (lostConfirmSubmit) lostConfirmSubmit.addEventListener('click', submitLost);
    const lostConfirmClose = document.getElementById('qs-lost-confirm-close');
    if (lostConfirmClose) lostConfirmClose.addEventListener('click', () => document.getElementById('qs-lost-confirm-modal').classList.add('hidden'));
    const lostConfirmCancel = document.getElementById('qs-lost-confirm-cancel');
    if (lostConfirmCancel) lostConfirmCancel.addEventListener('click', () => document.getElementById('qs-lost-confirm-modal').classList.add('hidden'));

    // --- Upload modal ---
    const uploadClose = document.getElementById('qs-upload-modal-close');
    if (uploadClose) uploadClose.addEventListener('click', () => document.getElementById('qs-upload-modal').classList.add('hidden'));
    const uploadCancel = document.getElementById('qs-upload-cancel-btn');
    if (uploadCancel) uploadCancel.addEventListener('click', () => document.getElementById('qs-upload-modal').classList.add('hidden'));

    const dropZone = document.getElementById('qs-upload-drop-zone');
    const fileInput = document.getElementById('qs-upload-file-input');
    if (dropZone && fileInput) {
      dropZone.addEventListener('click', () => fileInput.click());
      dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-primary','bg-primary/5'); });
      dropZone.addEventListener('dragleave', () => { dropZone.classList.remove('border-primary','bg-primary/5'); });
      dropZone.addEventListener('drop', e => {
        e.preventDefault();
        dropZone.classList.remove('border-primary','bg-primary/5');
        if (e.dataTransfer.files.length) handleFileSelect(e.dataTransfer.files[0]);
      });
      fileInput.addEventListener('change', () => { if (fileInput.files.length) handleFileSelect(fileInput.files[0]); });
    }

    const uploadForm = document.getElementById('qs-upload-form');
    if (uploadForm) uploadForm.addEventListener('submit', handleUpload);

    // --- Activity modal ---
    const activityClose = document.getElementById('qs-activity-modal-close');
    if (activityClose) activityClose.addEventListener('click', () => document.getElementById('qs-activity-modal').classList.add('hidden'));
    const activityCancel = document.getElementById('qs-activity-cancel-btn');
    if (activityCancel) activityCancel.addEventListener('click', () => document.getElementById('qs-activity-modal').classList.add('hidden'));
    const activitySubmit = document.getElementById('qs-activity-submit-btn');
    if (activitySubmit) activitySubmit.addEventListener('click', handleAddActivity);

    // --- Revision modal ---
    const revisionClose = document.getElementById('qs-revision-modal-close');
    if (revisionClose) revisionClose.addEventListener('click', () => document.getElementById('qs-revision-modal').classList.add('hidden'));
    const revisionCancel = document.getElementById('qs-revision-cancel-btn');
    if (revisionCancel) revisionCancel.addEventListener('click', () => document.getElementById('qs-revision-modal').classList.add('hidden'));
    const revisionSubmit = document.getElementById('qs-revision-submit-btn');
    if (revisionSubmit) revisionSubmit.addEventListener('click', handleCreateRevision);

    // --- Add Note ---
    const addNoteBtn = document.getElementById('qs-add-note-btn');
    if (addNoteBtn) addNoteBtn.addEventListener('click', handleAddNote);

    // --- Add Note from header ---
    const pgNoteBtn = document.getElementById('pgheader-add-note-btn');
    if (pgNoteBtn) pgNoteBtn.addEventListener('click', () => {
      const noteSection = document.getElementById('qsnotes-body');
      if (noteSection) { noteSection.scrollIntoView({behavior:'smooth'}); const inp = document.getElementById('qs-note-input'); if (inp) inp.focus(); }
    });

    // --- Download All ---
    const downloadBtn = document.getElementById('qs-download-all-btn');
    if (downloadBtn) downloadBtn.addEventListener('click', () => { window.location.href = DOWNLOAD_ALL_URL; });

    // --- Delete doc buttons ---
    document.querySelectorAll('.qs-delete-doc').forEach(btn => {
      btn.addEventListener('click', function() { handleDeleteDoc(this.dataset.docId); });
    });

    // --- Timeline filter buttons ---
    document.querySelectorAll('.qs-tl-filter').forEach(btn => {
      btn.addEventListener('click', function() {
        const filter = this.dataset.filter;
        // Update active button style
        document.querySelectorAll('.qs-tl-filter').forEach(b => {
          b.className = 'qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-surface-elevated text-text-muted border border-border hover:border-primary/30';
        });
        this.className = 'qs-tl-filter px-2 py-1 rounded text-[10px] font-medium bg-primary/15 text-primary border border-primary/30';
        // Filter items
        document.querySelectorAll('.qs-tl-item').forEach(item => {
          if (filter === 'all') { item.style.display = ''; return; }
          item.style.display = item.dataset.cat === filter ? '' : 'none';
        });
      });
    });
  }



  // ==========================================================
  // HANDLER FUNCTIONS
  // ==========================================================

  function validateDecisionForms() {
    // WON validation
    const wonBtn = document.getElementById('qs-confirm-won-btn');
    if (wonBtn) {
      const poNum = (document.getElementById('qs-po-number')?.value || '').trim();
      const poVal = (document.getElementById('qs-po-value')?.value || '').trim();
      wonBtn.disabled = !(poNum && poVal);
    }

    // LOST validation
    const lostBtn = document.getElementById('qs-confirm-lost-btn');
    if (lostBtn) {
      const reason = (document.getElementById('qs-loss-reason')?.value || '').trim();
      const feedback = (document.getElementById('qs-customer-feedback')?.value || '').trim();
      lostBtn.disabled = !(reason && feedback);
    }
  }

  function handleFileSelect(file) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const errEl = document.getElementById('qs-upload-error');
    const fileSelected = document.getElementById('qs-upload-file-selected');
    const submitBtn = document.getElementById('qs-upload-submit-btn');

    if (!ALLOWED_EXT.has(ext)) {
      errEl.textContent = `File type .${ext} is not allowed.`;
      errEl.classList.remove('hidden');
      selectedFile = null;
      submitBtn.disabled = true;
      return;
    }
    if (file.size > MAX_SIZE) {
      errEl.textContent = 'File too large. Maximum 50 MB.';
      errEl.classList.remove('hidden');
      selectedFile = null;
      submitBtn.disabled = true;
      return;
    }

    errEl.classList.add('hidden');
    selectedFile = file;
    fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`;
    fileSelected.classList.remove('hidden');

    const nameInput = document.getElementById('qs-upload-doc-name');
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = file.name.replace(/\.[^/.]+$/, '');
    }
    submitBtn.disabled = false;
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) return;
    const nameInput = document.getElementById('qs-upload-doc-name');
    const remarksInput = document.getElementById('qs-upload-remarks');
    const errEl = document.getElementById('qs-upload-error');
    const submitBtn = document.getElementById('qs-upload-submit-btn');
    const docName = (nameInput?.value || '').trim();
    if (!docName) { errEl.textContent = 'Document name is required.'; errEl.classList.remove('hidden'); return; }

    submitBtn.disabled = true;
    submitBtn.innerHTML = spinner() + 'Uploading...';

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('document_name', docName);
    formData.append('remarks', (remarksInput?.value || '').trim());
    formData.append('doc_type', uploadContext === 'communication' ? 'communication' : 'customer_submission');

    try {
      const res = await fetch(API_URL, { method: 'POST', body: formData });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Upload failed');
      document.getElementById('qs-upload-modal').classList.add('hidden');
      selectedFile = null;
      // Reload to show new doc
      await loadData();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Upload';
    }
  }

  async function handleDeleteDoc(docId) {
    if (!confirm('Delete this document?')) return;
    try {
      const res = await fetch(`${DOC_URL}/${docId}`, { method: 'DELETE' });
      if (!res.ok) { const r = await res.json(); alert(r.error || 'Delete failed'); return; }
      await loadData();
    } catch (e) {
      alert('Failed to delete document.');
    }
  }

  async function handleAddNote() {
    const input = document.getElementById('qs-note-input');
    const content = (input?.value || '').trim();
    if (!content) return;

    // Persist note to database as an activity
    try {
      await fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _activity: true,
          activity_type: 'note',
          activity_title: content.length > 80 ? content.slice(0, 80) + '...' : content,
          activity_description: content,
        })
      });
    } catch (e) { /* non-critical */ }

    const note = { content, user_name: userName, department: userDept, created_at: new Date().toISOString(), type: 'note' };
    notes.unshift(note);
    timeline.push({ type: 'note', date: note.created_at, user: userName, title: content.length > 80 ? content.slice(0, 80) + '...' : content, remarks: content, description: content, category: 'internal' });
    render();
    refreshSidebarActivityTrail();
  }

  async function handleSaveResponse() {
    const btn = document.getElementById('qs-save-response-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = spinner() + 'Saving...'; }

    const responseData = {
      customer_response_status: document.getElementById('qs-response-status')?.value || '',
      expected_award_date: document.getElementById('qs-expected-award')?.value || '',
      customer_decision_date: document.getElementById('qs-decision-date')?.value || '',
      last_customer_contact_date: document.getElementById('qs-last-contact')?.value || '',
      next_followup_date: document.getElementById('qs-next-followup')?.value || '',
      win_probability: document.getElementById('qs-win-prob')?.value || '',
    };

    try {
      const res = await fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(responseData)
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to save');

      // Add changes to timeline
      if (result.changes && result.changes.length > 0) {
        for (const change of result.changes) {
          timeline.push({ type: 'response_summary_updated', date: new Date().toISOString(), user: userName, title: 'Customer Response Summary updated', remarks: change, description: change, category: 'system' });
        }
      }

      if (btn) { btn.disabled = false; btn.innerHTML = '✓ Saved'; setTimeout(() => { btn.textContent = 'Save Response Summary'; }, 2000); }
    } catch (err) {
      alert(err.message || 'Failed to save response summary.');
      if (btn) { btn.disabled = false; btn.textContent = 'Save Response Summary'; }
    }
  }

  async function handleAddActivity() {
    const typeEl = document.getElementById('qs-activity-type');
    const titleEl = document.getElementById('qs-activity-title');
    const remarksEl = document.getElementById('qs-activity-remarks');
    const datetimeEl = document.getElementById('qs-activity-datetime');
    const statusEl = document.getElementById('qs-activity-status');
    const awardDateEl = document.getElementById('qs-activity-award-date');
    const followupDateEl = document.getElementById('qs-activity-followup-date');
    const winProbEl = document.getElementById('qs-activity-win-prob');

    const type = (typeEl?.value || '').trim();
    const title = (titleEl?.value || '').trim();
    const remarks = (remarksEl?.value || '').trim();
    const actDatetime = datetimeEl?.value || '';
    const customerStatus = (statusEl?.value || '').trim();
    const awardDate = (awardDateEl?.value || '').trim();
    const followupDate = (followupDateEl?.value || '').trim();
    const winProb = (winProbEl?.value || '').trim();

    if (!type || !title) { alert('Please select activity type and add a short title.'); return; }

    const actDate = actDatetime ? new Date(actDatetime).toISOString() : new Date().toISOString();

    // Build rich description showing only what changed
    let descParts = [];
    if (customerStatus) {
      const statusLabels = { awaiting_response:'Awaiting Customer Response', technical_discussion:'Technical Discussion', commercial_negotiation:'Commercial Discussion', negotiation:'Negotiation', price_revision_requested:'Price Revision Requested', customer_evaluation:'Customer Evaluation', po_expected:'PO Expected', po_received:'PO Received' };
      descParts.push('Customer Status: ' + (statusLabels[customerStatus] || customerStatus));
    }
    if (awardDate) descParts.push('Expected Award Date: ' + awardDate);
    if (followupDate) descParts.push('Next Follow-up: ' + followupDate);
    if (winProb) descParts.push('Win Probability: ' + winProb + '%');
    if (remarks) descParts.push(remarks);

    const description = descParts.join('\n');

    timeline.push({ type, date: actDate, user: userName, title, remarks: title, description, category: categorize(type) });

    // Close modal immediately for snappy UX
    document.getElementById('qs-activity-modal').classList.add('hidden');
    render();

    // Fire API calls in background (non-blocking)
    const bgSave = async () => {
      // Save customer status/award/followup/win to DB if any changed
      if (customerStatus || awardDate || followupDate || winProb) {
        try {
          const payload = {};
          if (customerStatus) payload.customer_response_status = customerStatus;
          if (awardDate) payload.expected_award_date = awardDate;
          if (followupDate) payload.next_followup_date = followupDate;
          if (winProb) payload.win_probability = winProb;
          await fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } catch (e) { /* non-critical */ }
      }

      // Persist the manual activity to the database
      try {
        await fetch(`/workspace/rfqs/${rfqId}/documents/response-summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _activity: true,
            activity_type: type,
            activity_title: title,
            activity_description: description,
            activity_date: actDate,
            customer_response_status: customerStatus || undefined,
            expected_award_date: awardDate || undefined,
            next_followup_date: followupDate || undefined,
            win_probability: winProb || undefined,
          })
        });
      } catch (e) { /* non-critical */ }

      refreshSidebarActivityTrail();
    };
    bgSave();
  }

  async function handleCreateRevision() {
    const valInput = document.getElementById('qs-rev-quote-value');
    const currInput = document.getElementById('qs-rev-currency');
    const reasonInput = document.getElementById('qs-rev-reason');
    const changesInput = document.getElementById('qs-rev-changes');
    const remarksInput = document.getElementById('qs-rev-remarks');
    const errEl = document.getElementById('qs-revision-error');
    const submitBtn = document.getElementById('qs-revision-submit-btn');

    const quoteVal = (valInput?.value || '').trim();
    const revCurrency = (currInput?.value || currency || 'INR').trim();
    const reason = (reasonInput?.value || '').trim();
    const changesSummary = (changesInput?.value || '').trim();
    const remarks = (remarksInput?.value || '').trim();

    // Validate
    if (!quoteVal || isNaN(Number(quoteVal)) || Number(quoteVal) < 0) {
      errEl.textContent = 'Please enter a valid new quote value.';
      errEl.classList.remove('hidden');
      return;
    }
    if (!reason) {
      errEl.textContent = 'Please select a reason for this revision.';
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.innerHTML = spinner() + 'Creating...';

    try {
      const res = await fetch(REVISIONS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quote_value: parseFloat(quoteVal),
          currency: revCurrency,
          reason,
          changes_summary: changesSummary,
          remarks,
        })
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to create revision');

      // Add to local revisions array
      revisions.unshift(result);

      // Add to timeline
      timeline.push({
        type: 'quote_revision',
        date: result.created_at,
        user: result.created_by_name || userName,
        title: `Quote Revision R${result.revision_number}: ${revCurrency} ${Number(quoteVal).toLocaleString('en-IN')}`,
        remarks: reason,
        description: changesSummary || reason,
        category: 'system'
      });

      document.getElementById('qs-revision-modal').classList.add('hidden');
      render();
      refreshSidebarActivityTrail();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Revision R' + (revisions.length + 1);
    }
  }



  // ==========================================================
  // WON / LOST SUBMISSION
  // ==========================================================

  function showWonConfirmation() {
    const poNum = document.getElementById('qs-po-number')?.value || '';
    const poVal = document.getElementById('qs-po-value')?.value || '';
    const wonCurr = document.getElementById('qs-won-currency')?.value || currency;

    const summary = document.getElementById('qs-won-confirm-summary');
    if (summary) {
      summary.innerHTML = `
        <p class="text-xs"><span class="text-text-muted">PO Number:</span> <strong>${esc(poNum)}</strong></p>
        <p class="text-xs"><span class="text-text-muted">PO Value:</span> <strong>${wonCurr} ${Number(poVal).toLocaleString('en-IN')}</strong></p>
        <p class="text-xs"><span class="text-text-muted">RFQ:</span> <strong>${esc(rfqNumber)}</strong></p>
        <p class="text-xs"><span class="text-text-muted">Customer:</span> <strong>${esc(customerName)}</strong></p>
      `;
    }
    document.getElementById('qs-won-confirm-modal').classList.remove('hidden');
  }

  function showLostConfirmation() {
    const reason = document.getElementById('qs-loss-reason')?.value || '';
    const competitor = document.getElementById('qs-competitor-name')?.value || '';
    const feedback = document.getElementById('qs-customer-feedback')?.value || '';

    const reasonLabels = {
      price_too_high: 'Price Too High', technical_rejection: 'Technical Rejection',
      quality_concern: 'Quality Concern', delivery_timeline: 'Delivery Timeline',
      customer_cancelled: 'Customer Cancelled Project', existing_supplier: 'Awarded to Existing Supplier',
      competitor_selected: 'Competitor Selected', no_response: 'No Response',
      internal_decision: 'Internal Decision', other: 'Other'
    };

    const summary = document.getElementById('qs-lost-confirm-summary');
    if (summary) {
      summary.innerHTML = `
        <p class="text-xs"><span class="text-text-muted">Loss Reason:</span> <strong>${esc(reasonLabels[reason] || reason)}</strong></p>
        ${competitor ? '<p class="text-xs"><span class="text-text-muted">Competitor:</span> <strong>' + esc(competitor) + '</strong></p>' : ''}
        <p class="text-xs"><span class="text-text-muted">Customer Feedback:</span> <strong>${esc(feedback.slice(0, 100))}${feedback.length > 100 ? '...' : ''}</strong></p>
        <p class="text-xs"><span class="text-text-muted">RFQ:</span> <strong>${esc(rfqNumber)}</strong></p>
      `;
    }
    document.getElementById('qs-lost-confirm-modal').classList.remove('hidden');
  }

  async function submitWon() {
    const btn = document.getElementById('qs-won-confirm-submit');
    const errEl = document.getElementById('qs-won-confirm-error');
    btn.disabled = true;
    btn.innerHTML = spinner() + 'Processing...';
    errEl.classList.add('hidden');

    try {
      const res = await fetch(WORKFLOW_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_won',
          po_number: document.getElementById('qs-po-number')?.value || '',
          po_value: parseFloat(document.getElementById('qs-po-value')?.value) || 0,
          po_date: document.getElementById('qs-po-date')?.value || '',
          awarded_quantity: parseInt(document.getElementById('qs-awarded-qty')?.value) || null,
          currency: document.getElementById('qs-won-currency')?.value || currency,
          sop_date: document.getElementById('qs-sop-date')?.value || '',
          annual_business: parseFloat(document.getElementById('qs-annual-biz')?.value) || null,
          remarks: document.getElementById('qs-won-remarks')?.value || '',
        })
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to mark as won');

      // Success — reload page to show WON state
      window.location.reload();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Confirm — Mark WON';
    }
  }

  async function submitLost() {
    const btn = document.getElementById('qs-lost-confirm-submit');
    const errEl = document.getElementById('qs-lost-confirm-error');
    btn.disabled = true;
    btn.innerHTML = spinner() + 'Processing...';
    errEl.classList.add('hidden');

    const futureOpp = document.getElementById('qs-future-opp')?.checked || false;

    try {
      const res = await fetch(WORKFLOW_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_lost',
          loss_reason: document.getElementById('qs-loss-reason')?.value || '',
          loss_category: document.getElementById('qs-loss-category')?.value || '',
          competitor_name: document.getElementById('qs-competitor-name')?.value || '',
          competitor_price: parseFloat(document.getElementById('qs-competitor-price')?.value) || null,
          customer_feedback: document.getElementById('qs-customer-feedback')?.value || '',
          future_opportunity: futureOpp,
          requote_date: futureOpp ? document.getElementById('qs-requote-date')?.value || '' : '',
          followup_reminder: futureOpp ? document.getElementById('qs-followup-reminder')?.value || '' : '',
          future_remarks: futureOpp ? document.getElementById('qs-future-remarks')?.value || '' : '',
        })
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to mark as lost');

      // Success — reload page to show LOST state
      window.location.reload();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Confirm — Mark LOST';
    }
  }

  // ==========================================================
  // INITIALIZATION
  // ==========================================================
  loadData();

})();
