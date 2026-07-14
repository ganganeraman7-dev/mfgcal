// Management Review Documents & Approval UI
(function() {
  const section = document.getElementById('management-review-docs-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const rfqStatus = section.dataset.rfqStatus;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/management-review`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let reviewData = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // --- Utilities ---
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
  function formatNumber(n) { if (!n) return '0'; return Number(n).toLocaleString('en-IN'); }

  function spinner() {
    return '<svg class="animate-spin h-4 w-4 inline-block mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>';
  }

  // --- Build UI ---
  function buildUI() {
    section.innerHTML = `
      <div class="bg-surface-card border border-border rounded-xl overflow-hidden">
        <!-- Header -->
        <div id="mgmt-review-toggle" class="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-surface-elevated/50 transition-colors">
          <div class="flex items-center gap-2">
            <svg id="mgmt-review-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            <h3 class="text-sm font-semibold text-text-primary">Management Review</h3>
            <span id="mgmt-review-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span>
          </div>
          <div id="mgmt-review-header-stats" class="text-[10px] text-text-muted"></div>
        </div>

        <!-- Collapsed Summary -->
        <div id="mgmt-review-collapsed-summary" class="hidden px-4 pb-3">
          <p id="mgmt-review-cs-status" class="text-xs text-text-muted"></p>
        </div>

        <!-- Expanded Content -->
        <div id="mgmt-review-expanded" class="border-t border-border/30">
          <!-- Loading -->
          <div id="mgmt-review-loading" class="px-4 py-8 text-center">
            ${spinner()}<span class="text-xs text-text-muted">Loading Management Review...</span>
          </div>

          <!-- Content (hidden until loaded) -->
          <div id="mgmt-review-content" class="hidden">
            <!-- Review Checklist -->
            <div id="mgmt-review-checklist" class="px-4 py-3 border-b border-border/20">
              <p class="text-xs font-semibold text-text-primary mb-2">Review Checklist</p>
              <div id="mgmt-review-checklist-items" class="space-y-1"></div>
              <p id="mgmt-review-checklist-warning" class="hidden mt-2 text-xs text-warning bg-warning/10 border border-warning/20 rounded-lg px-3 py-2"></p>
            </div>

            <!-- Approval Summary -->
            <div id="mgmt-review-approval-summary" class="hidden px-4 py-3 border-b border-border/20">
              <p class="text-xs font-semibold text-text-primary mb-2">Approval Summary</p>
              <div id="mgmt-review-summary-content" class="space-y-1"></div>
            </div>

            <!-- Documents Section -->
            <div class="px-4 py-3 border-b border-border/20">
              <div class="flex items-center justify-between mb-2">
                <p class="text-xs font-semibold text-text-primary">Management Documents</p>
                <button id="mgmt-review-add-btn" class="hidden px-3 py-1.5 bg-primary text-white text-[10px] font-semibold rounded-lg hover:bg-primary/90 transition-colors" onclick="window._mgmtReviewAddDoc()">+ Add Document</button>
              </div>
              <div id="mgmt-review-doc-list"></div>
            </div>

            <!-- Action Buttons -->
            <div id="mgmt-review-actions" class="hidden px-4 py-3">
              <div class="flex items-center gap-2 flex-wrap">
                <button id="mgmt-review-approve-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-success/15 text-success border border-success/30 hover:bg-success/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" disabled>✓ Approve RFQ</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Upload Modal -->
      <div id="mgmt-review-upload-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 id="mgmt-review-modal-title" class="text-sm font-semibold text-text-primary">Upload Document</h4>
            <button id="mgmt-review-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <form id="mgmt-review-upload-form" class="p-4 space-y-3">
            <input type="hidden" id="mgmt-review-doc-id" />
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Document Name *</label>
              <input id="mgmt-review-doc-name" type="text" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary" placeholder="e.g. Management Approval Note, Risk Assessment" required />
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">File *</label>
              <div id="mgmt-review-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
                <p class="text-xs text-text-muted">Drag & drop or click to select file</p>
                <p class="text-[10px] text-text-muted mt-1">Max 50 MB · PDF, Office, CAD, Images, Archives</p>
              </div>
              <input id="mgmt-review-file-input" type="file" class="hidden" />
              <p id="mgmt-review-file-selected" class="hidden text-[10px] text-success mt-1"></p>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks (optional)</label>
              <textarea id="mgmt-review-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Any notes about this document..."></textarea>
            </div>
            <p id="mgmt-review-upload-error" class="hidden text-danger text-xs"></p>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" id="mgmt-review-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button type="submit" id="mgmt-review-submit-upload-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-40" disabled>Upload</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Approve Confirmation Modal -->
      <div id="mgmt-review-approve-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 class="text-sm font-semibold text-success">✓ Approve RFQ</h4>
            <button id="mgmt-review-approve-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <div class="p-4 space-y-3">
            <div id="mgmt-review-approve-summary" class="space-y-1"></div>
            <p class="text-xs text-text-muted border-t border-border/30 pt-3">This will approve the RFQ and advance the workflow to Quote Ready status.</p>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button id="mgmt-review-approve-cancel" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button id="mgmt-review-approve-confirm" class="px-4 py-2 rounded-lg text-xs font-semibold bg-success text-white hover:bg-success/90 transition-colors">Confirm Approval</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Send Back Modal -->
      <div id="mgmt-review-sendback-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 class="text-sm font-semibold text-warning">↩ Send Back RFQ</h4>
            <button id="mgmt-review-sendback-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <div class="p-4 space-y-3">
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-2">Send Back To *</label>
              <div class="flex items-center gap-4">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="mgmt-sendback-target" value="product_development" class="text-primary" checked />
                  <span class="text-xs text-text-primary">Product Development</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="mgmt-sendback-target" value="customer_pricing" class="text-primary" />
                  <span class="text-xs text-text-primary">Customer Pricing</span>
                </label>
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Reason *</label>
              <textarea id="mgmt-review-sendback-reason" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Reason for sending back..." required></textarea>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Additional Comments (optional)</label>
              <textarea id="mgmt-review-sendback-comments" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Any additional context..."></textarea>
            </div>
            <p id="mgmt-review-sendback-error" class="hidden text-danger text-xs"></p>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button id="mgmt-review-sendback-cancel" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button id="mgmt-review-sendback-confirm" class="px-4 py-2 rounded-lg text-xs font-semibold bg-warning text-white hover:bg-warning/90 transition-colors disabled:opacity-40" disabled>Send Back</button>
            </div>
          </div>
        </div>
      </div>

    `;
  }

  // Build the UI shell
  buildUI();

  // --- DOM Refs ---
  const toggle = document.getElementById('mgmt-review-toggle');
  const chevron = document.getElementById('mgmt-review-chevron');
  const expanded = document.getElementById('mgmt-review-expanded');
  const collapsedSummary = document.getElementById('mgmt-review-collapsed-summary');
  const headerBadge = document.getElementById('mgmt-review-header-badge');
  const headerStats = document.getElementById('mgmt-review-header-stats');
  const csStatus = document.getElementById('mgmt-review-cs-status');
  const loadingEl = document.getElementById('mgmt-review-loading');
  const contentEl = document.getElementById('mgmt-review-content');
  const checklistItems = document.getElementById('mgmt-review-checklist-items');
  const checklistWarning = document.getElementById('mgmt-review-checklist-warning');
  const approvalSummarySection = document.getElementById('mgmt-review-approval-summary');
  const summaryContent = document.getElementById('mgmt-review-summary-content');
  const docList = document.getElementById('mgmt-review-doc-list');
  const addBtn = document.getElementById('mgmt-review-add-btn');
  const actionsSection = document.getElementById('mgmt-review-actions');
  const approveBtn = document.getElementById('mgmt-review-approve-btn');
  const sendBackBtn = null; // Send back handled by header buttons

  // Upload modal refs
  const uploadModal = document.getElementById('mgmt-review-upload-modal');
  const modalTitle = document.getElementById('mgmt-review-modal-title');
  const uploadForm = document.getElementById('mgmt-review-upload-form');
  const docIdInput = document.getElementById('mgmt-review-doc-id');
  const docNameInput = document.getElementById('mgmt-review-doc-name');
  const fileInput = document.getElementById('mgmt-review-file-input');
  const dropZone = document.getElementById('mgmt-review-drop-zone');
  const fileSelected = document.getElementById('mgmt-review-file-selected');
  const remarksInput = document.getElementById('mgmt-review-remarks');
  const modalSubmitBtn = document.getElementById('mgmt-review-submit-upload-btn');
  const cancelBtn = document.getElementById('mgmt-review-cancel-btn');
  const closeBtn = document.getElementById('mgmt-review-modal-close');
  const uploadError = document.getElementById('mgmt-review-upload-error');

  // Approve modal refs
  const approveModal = document.getElementById('mgmt-review-approve-modal');
  const approveSummary = document.getElementById('mgmt-review-approve-summary');
  const approveConfirmBtn = document.getElementById('mgmt-review-approve-confirm');
  const approveCancelBtn = document.getElementById('mgmt-review-approve-cancel');
  const approveModalClose = document.getElementById('mgmt-review-approve-modal-close');

  // Send back modal refs
  const sendBackModal = document.getElementById('mgmt-review-sendback-modal');
  const sendBackReason = document.getElementById('mgmt-review-sendback-reason');
  const sendBackComments = document.getElementById('mgmt-review-sendback-comments');
  const sendBackConfirmBtn = document.getElementById('mgmt-review-sendback-confirm');
  const sendBackCancelBtn = document.getElementById('mgmt-review-sendback-cancel');
  const sendBackModalClose = document.getElementById('mgmt-review-sendback-modal-close');
  const sendBackError = document.getElementById('mgmt-review-sendback-error');


  // --- Collapse/Expand ---
  let isExpanded = sessionStorage.getItem('mgmt_review_expanded') !== 'false';

  function setExpanded(val) {
    isExpanded = val;
    sessionStorage.setItem('mgmt_review_expanded', val ? 'true' : 'false');
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (expanded) expanded.classList.toggle('hidden', !val);
    if (collapsedSummary) collapsedSummary.classList.toggle('hidden', val);
  }

  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));
  setExpanded(isExpanded);


  // --- Load Data ---
  async function loadReviewData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      reviewData = await res.json();
      if (loadingEl) loadingEl.classList.add('hidden');
      if (contentEl) contentEl.classList.remove('hidden');
      renderAll();
    } catch (e) {
      if (loadingEl) loadingEl.innerHTML = '<p class="text-xs text-danger p-4">Failed to load Management Review data.</p>';
    }
  }

  function renderAll() {
    renderHeader();
    renderChecklist();
    renderApprovalSummary();
    renderDocuments();
    renderActions();
  }



  // --- Render Header ---
  function renderHeader() {
    if (!reviewData) return;
    const v = reviewData.validation;
    const checklist = reviewData.review_checklist;

    if (headerStats) headerStats.textContent = `${v.document_count} Document${v.document_count !== 1 ? 's' : ''}`;

    if (headerBadge) {
      if (v.is_locked) {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-500/15 text-gray-400';
        headerBadge.textContent = '🔒 Locked';
      } else if (checklist && checklist.all_passed) {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/15 text-success';
        headerBadge.textContent = '✓ Ready to Approve';
      } else {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/15 text-warning';
        headerBadge.textContent = '⚠ Pending Review';
      }
      headerBadge.classList.remove('hidden');
    }

    if (csStatus) {
      if (v.is_locked) {
        csStatus.innerHTML = '<span class="text-gray-400 font-medium">🔒 Management Review Locked</span>';
      } else if (checklist && checklist.all_passed) {
        csStatus.innerHTML = '<span class="text-success font-medium">✓ All checks passed — Ready for approval</span>';
      } else {
        csStatus.innerHTML = '<span class="text-warning font-medium">⚠ Review in progress</span>';
      }
    }
  }


  // --- Render Checklist ---
  function renderChecklist() {
    if (!reviewData || !checklistItems) return;
    const cl = reviewData.review_checklist;
    if (!cl) { checklistItems.innerHTML = '<p class="text-xs text-text-muted">Checklist not available.</p>'; return; }

    const items = [
      { key: 'pd_consolidation_completed', label: 'Product Development Consolidation Completed' },
      { key: 'customer_pricing_completed', label: 'Customer Pricing Completed' },
      { key: 'customer_pricing_docs_uploaded', label: 'Customer Pricing Documents Uploaded' },
      { key: 'technical_package_available', label: 'Complete Technical Package Available' },
    ];

    let html = '';
    for (const item of items) {
      const passed = cl[item.key];
      const icon = passed ? '<span class="text-success">✓</span>' : '<span class="text-danger">✗</span>';
      const textClass = passed ? 'text-text-primary' : 'text-text-muted';
      html += `<p class="text-xs ${textClass} flex items-center gap-2">${icon} ${esc(item.label)}</p>`;
    }
    checklistItems.innerHTML = html;

    if (checklistWarning) {
      if (!cl.all_passed) {
        checklistWarning.textContent = 'Customer Pricing must complete all commercial requirements before Management approval.';
        checklistWarning.classList.remove('hidden');
      } else {
        checklistWarning.classList.add('hidden');
      }
    }
  }


  // --- Render Approval Summary ---
  function renderApprovalSummary() {
    if (!reviewData || !approvalSummarySection || !summaryContent) return;
    const cl = reviewData.review_checklist;
    const summary = reviewData.approval_summary;

    if (!cl || !cl.all_passed || !summary) {
      approvalSummarySection.classList.add('hidden');
      return;
    }

    approvalSummarySection.classList.remove('hidden');
    let html = '';
    html += `<p class="text-xs"><span class="text-text-muted">Quote Value:</span> <span class="font-medium">${esc(summary.currency || '')} ${formatNumber(summary.quote_value)}</span></p>`;
    html += `<p class="text-xs"><span class="text-text-muted">Customer:</span> <span class="font-medium">${esc(summary.customer_name || '-')}</span></p>`;
    html += `<p class="text-xs"><span class="text-text-muted">Product:</span> <span class="font-medium">${esc(summary.part_name || '-')}</span></p>`;
    html += `<p class="text-xs"><span class="text-text-muted">Customer Pricing Documents:</span> <span class="font-medium">${summary.customer_pricing_doc_count || 0}</span></p>`;
    html += `<p class="text-xs"><span class="text-text-muted">Management Documents:</span> <span class="font-medium">${summary.management_doc_count || 0}</span></p>`;
    html += `<p class="text-xs text-success font-medium mt-1">✓ Final Review Completed</p>`;
    summaryContent.innerHTML = html;
  }


  // --- Render Documents ---
  function renderDocuments() {
    if (!reviewData || !docList) return;
    const docs = reviewData.documents;
    const v = reviewData.validation;

    // Show/hide add button
    if (addBtn) {
      if (canEdit && !v.is_locked) {
        addBtn.classList.remove('hidden');
      } else {
        addBtn.classList.add('hidden');
      }
    }

    if (!docs || docs.length === 0) {
      docList.innerHTML = '<p class="px-2 py-6 text-xs text-text-muted italic text-center">No Management Review documents uploaded yet.</p>';
      return;
    }

    let html = '<div class="divide-y divide-border/20">';
    for (const doc of docs) {
      html += `<div class="py-2.5 flex items-center justify-between group">`;
      html += `<div class="min-w-0 mr-2 flex-1">`;
      html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
      html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name || '')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p>`;
      html += `</div>`;
      html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
      html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Preview">Preview</a>`;
      html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Download">Download</a>`;
      if (canEdit && !v.is_locked) {
        html += `<button onclick="window._mgmtReviewReplaceDoc('${doc.id}','${esc(doc.document_name || '')}','${esc(doc.remarks || '')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
        html += `<button onclick="window._mgmtReviewDeleteDoc('${doc.id}','${esc(doc.document_name || doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
      }
      html += `</div></div>`;
    }
    html += '</div>';
    docList.innerHTML = html;
  }


  // --- Render Actions ---
  function renderActions() {
    if (!reviewData || !actionsSection) return;
    const cl = reviewData.review_checklist;

    // Only show actions if canEdit and status is management_review
    if (canEdit && rfqStatus === 'management_review') {
      actionsSection.classList.remove('hidden');
      // Approve button enabled only if all checks pass
      if (approveBtn) {
        approveBtn.disabled = !(cl && cl.all_passed);
        approveBtn.title = (cl && cl.all_passed) ? '' : 'All checklist items must pass before approval';
      }
    } else {
      actionsSection.classList.add('hidden');
    }
  }



  // --- Upload Modal Logic ---
  function openUploadModal(replaceDocId, existingName, existingRemarks) {
    isReplaceMode = !!replaceDocId;
    if (docIdInput) docIdInput.value = replaceDocId || '';
    if (docNameInput) { docNameInput.value = existingName || ''; }
    if (remarksInput) remarksInput.value = existingRemarks || '';
    selectedFile = null;
    if (fileInput) fileInput.value = '';
    if (fileSelected) fileSelected.classList.add('hidden');
    if (uploadError) uploadError.classList.add('hidden');
    if (modalTitle) modalTitle.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document';
    if (modalSubmitBtn) modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload';
    updateUploadSubmitState();
    if (uploadModal) uploadModal.classList.remove('hidden');
    if (docNameInput) docNameInput.focus();
  }

  function closeUploadModal() {
    if (uploadModal) uploadModal.classList.add('hidden');
    selectedFile = null;
    isReplaceMode = false;
  }

  function updateUploadSubmitState() {
    if (!modalSubmitBtn || !docNameInput) return;
    const hasName = docNameInput.value.trim().length > 0;
    modalSubmitBtn.disabled = !(hasName && (isReplaceMode || !!selectedFile));
  }

  function selectFile(file) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXT.has(ext)) { if (uploadError) { uploadError.textContent = `File type .${ext} not allowed.`; uploadError.classList.remove('hidden'); } return; }
    if (file.size > MAX_SIZE) { if (uploadError) { uploadError.textContent = 'File too large (max 50 MB).'; uploadError.classList.remove('hidden'); } return; }
    selectedFile = file;
    if (fileSelected) { fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; fileSelected.classList.remove('hidden'); }
    if (uploadError) uploadError.classList.add('hidden');
    updateUploadSubmitState();
  }

  // Upload modal event listeners
  if (dropZone) {
    dropZone.addEventListener('click', () => fileInput && fileInput.click());
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-primary', 'bg-primary/5'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-primary', 'bg-primary/5'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('border-primary', 'bg-primary/5'); if (e.dataTransfer?.files?.[0]) selectFile(e.dataTransfer.files[0]); });
  }
  if (fileInput) fileInput.addEventListener('change', () => { if (fileInput.files?.[0]) selectFile(fileInput.files[0]); });
  if (docNameInput) docNameInput.addEventListener('input', updateUploadSubmitState);
  if (closeBtn) closeBtn.addEventListener('click', closeUploadModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeUploadModal);
  if (uploadModal) uploadModal.addEventListener('click', e => { if (e.target === uploadModal) closeUploadModal(); });

  // Upload form submission
  if (uploadForm) {
    uploadForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (uploadError) uploadError.classList.add('hidden');
      if (modalSubmitBtn) { modalSubmitBtn.disabled = true; modalSubmitBtn.textContent = 'Uploading...'; }
      try {
        const fd = new FormData();
        fd.append('document_name', docNameInput.value.trim());
        fd.append('remarks', remarksInput.value.trim());
        if (isReplaceMode) {
          fd.append('document_id', docIdInput.value);
          if (selectedFile) fd.append('file', selectedFile);
          const r = await fetch(API_URL, { method: 'PUT', body: fd });
          if (!r.ok) throw new Error((await r.json()).error || 'Replace failed');
        } else {
          if (!selectedFile) throw new Error('Select a file');
          fd.append('file', selectedFile);
          const r = await fetch(API_URL, { method: 'POST', body: fd });
          if (!r.ok) throw new Error((await r.json()).error || 'Upload failed');
        }
        closeUploadModal();
        await loadReviewData();
      } catch (err) {
        if (uploadError) { uploadError.textContent = err.message || 'Failed'; uploadError.classList.remove('hidden'); }
      } finally {
        if (modalSubmitBtn) { modalSubmitBtn.disabled = false; modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload'; }
      }
    });
  }



  // --- Approve Modal Logic ---
  function openApproveModal() {
    if (!reviewData || !reviewData.review_checklist || !reviewData.review_checklist.all_passed) return;
    const summary = reviewData.approval_summary;
    if (approveSummary && summary) {
      let html = '<div class="space-y-1 bg-surface-elevated rounded-lg p-3">';
      html += `<p class="text-xs"><span class="text-text-muted">Quote Value:</span> <span class="font-medium">${esc(summary.currency || '')} ${formatNumber(summary.quote_value)}</span></p>`;
      html += `<p class="text-xs"><span class="text-text-muted">Customer:</span> <span class="font-medium">${esc(summary.customer_name || '-')}</span></p>`;
      html += `<p class="text-xs"><span class="text-text-muted">Product:</span> <span class="font-medium">${esc(summary.part_name || '-')}</span></p>`;
      html += `<p class="text-xs"><span class="text-text-muted">Customer Pricing Docs:</span> <span class="font-medium">${summary.customer_pricing_doc_count || 0}</span></p>`;
      html += `<p class="text-xs"><span class="text-text-muted">Management Docs:</span> <span class="font-medium">${summary.management_doc_count || 0}</span></p>`;
      html += '</div>';
      approveSummary.innerHTML = html;
    }
    if (approveModal) approveModal.classList.remove('hidden');
  }

  function closeApproveModal() {
    if (approveModal) approveModal.classList.add('hidden');
  }

  if (approveBtn) approveBtn.addEventListener('click', openApproveModal);
  if (approveModalClose) approveModalClose.addEventListener('click', closeApproveModal);
  if (approveCancelBtn) approveCancelBtn.addEventListener('click', closeApproveModal);
  if (approveModal) approveModal.addEventListener('click', e => { if (e.target === approveModal) closeApproveModal(); });

  if (approveConfirmBtn) {
    approveConfirmBtn.addEventListener('click', async () => {
      approveConfirmBtn.disabled = true;
      approveConfirmBtn.textContent = 'Approving...';
      try {
        const res = await fetch(WORKFLOW_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'approve' }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Approval failed');
        }
        approveConfirmBtn.textContent = '✓ Approved';
        setTimeout(() => window.location.reload(), 1000);
      } catch (e) {
        alert(e.message || 'Failed to approve RFQ.');
        approveConfirmBtn.disabled = false;
        approveConfirmBtn.textContent = 'Confirm Approval';
      }
    });
  }



  // --- Send Back Modal Logic ---
  function openSendBackModal(preselectedTarget) {
    if (sendBackReason) sendBackReason.value = '';
    if (sendBackComments) sendBackComments.value = '';
    if (sendBackError) sendBackError.classList.add('hidden');
    // Pre-select target radio if provided
    if (preselectedTarget) {
      const radio = document.querySelector(`input[name="mgmt-sendback-target"][value="${preselectedTarget}"]`);
      if (radio) radio.checked = true;
    }
    updateSendBackState();
    if (sendBackModal) sendBackModal.classList.remove('hidden');
    if (sendBackReason) sendBackReason.focus();
  }

  function closeSendBackModal() {
    if (sendBackModal) sendBackModal.classList.add('hidden');
  }

  function updateSendBackState() {
    if (!sendBackConfirmBtn || !sendBackReason) return;
    sendBackConfirmBtn.disabled = sendBackReason.value.trim().length === 0;
  }

  if (sendBackBtn) sendBackBtn.addEventListener('click', openSendBackModal);
  // Also listen for header send-back buttons
  document.querySelectorAll('.mgmt-header-sendback').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-sendback-target');
      openSendBackModal(target);
    });
  });
  if (sendBackModalClose) sendBackModalClose.addEventListener('click', closeSendBackModal);
  if (sendBackCancelBtn) sendBackCancelBtn.addEventListener('click', closeSendBackModal);
  if (sendBackModal) sendBackModal.addEventListener('click', e => { if (e.target === sendBackModal) closeSendBackModal(); });
  if (sendBackReason) sendBackReason.addEventListener('input', updateSendBackState);

  if (sendBackConfirmBtn) {
    sendBackConfirmBtn.addEventListener('click', async () => {
      const reason = sendBackReason ? sendBackReason.value.trim() : '';
      if (!reason) { if (sendBackError) { sendBackError.textContent = 'Reason is required.'; sendBackError.classList.remove('hidden'); } return; }

      const targetRadio = document.querySelector('input[name="mgmt-sendback-target"]:checked');
      const target = targetRadio ? targetRadio.value : 'product_development';
      const action = target === 'product_development' ? 'send_back_pd' : 'reject';
      const comments = sendBackComments ? sendBackComments.value.trim() : '';

      sendBackConfirmBtn.disabled = true;
      sendBackConfirmBtn.textContent = 'Sending...';
      if (sendBackError) sendBackError.classList.add('hidden');

      try {
        const res = await fetch(WORKFLOW_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, reason, comments }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Send back failed');
        }
        sendBackConfirmBtn.textContent = '✓ Sent Back';
        setTimeout(() => window.location.reload(), 1000);
      } catch (e) {
        if (sendBackError) { sendBackError.textContent = e.message || 'Failed'; sendBackError.classList.remove('hidden'); }
        sendBackConfirmBtn.disabled = false;
        sendBackConfirmBtn.textContent = 'Send Back';
      }
    });
  }



  // --- Global Handlers ---
  window._mgmtReviewAddDoc = () => openUploadModal(null, '', '');
  window._mgmtReviewReplaceDoc = (docId, docName, remarks) => openUploadModal(docId, docName, remarks);
  window._mgmtReviewDeleteDoc = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"? This action cannot be undone.`)) return;
    try {
      const r = await fetch(API_URL, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: docId }) });
      if (!r.ok) { const err = await r.json(); alert(err.error || 'Delete failed'); return; }
      await loadReviewData();
    } catch { alert('Delete failed.'); }
  };


  // --- Init ---
  loadReviewData();
})();
