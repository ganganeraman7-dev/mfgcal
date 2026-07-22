// Management Approval Screen UI (screen_key = management_approval)
// Shows: RFQ summary, documents from all prior departments, management remarks, approve/send-back actions.
// Does NOT show quotation fields — those belong to the later quote_preparation step.
(function() {
  const section = document.getElementById('management-review-docs-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const effectiveStatus = section.dataset.effectiveStatus || section.dataset.rfqStatus;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/management-review`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const DOC_BASE_URL = `/workspace/rfqs/${rfqId}/documents`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let reviewData = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // --- Utilities ---
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
  function spinner() { return '<svg class="animate-spin h-4 w-4 inline-block mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>'; }

  // --- Build Main UI Shell ---
  function buildUI() {
    section.innerHTML = buildShellHTML();
  }

  function buildShellHTML() {
    return `
      <div class="bg-surface-card border border-border rounded-xl overflow-hidden">
        <!-- Header -->
        <div id="mgmt-approval-toggle" class="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-surface-elevated/50 transition-colors">
          <div class="flex items-center gap-2">
            <svg id="mgmt-approval-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform:rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            <svg class="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
            <h3 class="text-sm font-semibold text-text-primary">Management Approval</h3>
            <span id="mgmt-approval-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span>
          </div>
          <div id="mgmt-approval-stats" class="text-[10px] text-text-muted"></div>
        </div>

        <!-- Loading -->
        <div id="mgmt-approval-loading" class="px-4 py-8 text-center border-t border-border/30">
          ${spinner()}<span class="text-xs text-text-muted">Loading Management Approval...</span>
        </div>

        <!-- Content (hidden until loaded) -->
        <div id="mgmt-approval-content" class="hidden border-t border-border/30">
          <!-- Management Documents (upload area) -->
          <div id="mgmt-approval-mgmt-docs" class="px-4 py-3 border-b border-border/20"></div>

          <!-- Management Remarks -->
          <div id="mgmt-approval-remarks" class="px-4 py-3 border-b border-border/20"></div>

          <!-- Action Buttons -->
          <div id="mgmt-approval-actions" class="px-4 py-4"></div>
        </div>
      </div>

      ${buildUploadModalHTML()}
      ${buildApproveModalHTML()}
      ${buildSendBackModalHTML()}
    `;
  }

  function buildUploadModalHTML() {
    return `
      <div id="mgmt-upload-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 id="mgmt-upload-modal-title" class="text-sm font-semibold text-text-primary">Upload Document</h4>
            <button id="mgmt-upload-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <form id="mgmt-upload-form" class="p-4 space-y-3">
            <input type="hidden" id="mgmt-upload-doc-id" />
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Document Name *</label>
              <input id="mgmt-upload-doc-name" type="text" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary" placeholder="e.g. Approval Note, Risk Assessment" required />
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">File *</label>
              <div id="mgmt-upload-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
                <p class="text-xs text-text-muted">Drag & drop or click to select file</p>
                <p class="text-[10px] text-text-muted mt-1">Max 50 MB · PDF, Office, CAD, Images, Archives</p>
              </div>
              <input id="mgmt-upload-file-input" type="file" class="hidden" />
              <p id="mgmt-upload-file-selected" class="hidden text-[10px] text-success mt-1"></p>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Remarks (optional)</label>
              <textarea id="mgmt-upload-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Any notes..."></textarea>
            </div>
            <p id="mgmt-upload-error" class="hidden text-danger text-xs"></p>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" id="mgmt-upload-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button type="submit" id="mgmt-upload-submit-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-40" disabled>Upload</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function buildApproveModalHTML() {
    return `
      <div id="mgmt-approve-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 class="text-sm font-semibold text-success">✓ Approve & Continue</h4>
            <button id="mgmt-approve-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <div class="p-4 space-y-3">
            <p class="text-xs text-text-primary">You are approving this RFQ. The workflow will advance to the next step (Quote Preparation).</p>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Approval Remarks (optional)</label>
              <textarea id="mgmt-approve-remarks" rows="2" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Any remarks..."></textarea>
            </div>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button id="mgmt-approve-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button id="mgmt-approve-confirm-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-success text-white hover:bg-success/90 transition-colors">Confirm Approval</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildSendBackModalHTML() {
    return `
      <div id="mgmt-sendback-modal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl">
          <div class="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <h4 class="text-sm font-semibold text-warning">↩ Send Back</h4>
            <button id="mgmt-sendback-modal-close" class="text-text-muted hover:text-text-primary text-lg">&times;</button>
          </div>
          <div class="p-4 space-y-3">
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-2">Send Back To *</label>
              <div class="flex items-center gap-4">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="mgmt-sb-target" value="customer_pricing" class="text-primary" checked />
                  <span class="text-xs text-text-primary">Commercial</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name="mgmt-sb-target" value="product_development" class="text-primary" />
                  <span class="text-xs text-text-primary">Product Development</span>
                </label>
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-medium text-text-muted mb-1">Reason *</label>
              <textarea id="mgmt-sendback-reason" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Reason for sending back..." required></textarea>
            </div>
            <p id="mgmt-sendback-error" class="hidden text-danger text-xs"></p>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button id="mgmt-sendback-cancel-btn" class="px-4 py-2 rounded-lg text-xs font-semibold text-text-muted hover:bg-surface-elevated transition-colors">Cancel</button>
              <button id="mgmt-sendback-confirm-btn" class="px-4 py-2 rounded-lg text-xs font-semibold bg-warning text-white hover:bg-warning/90 transition-colors disabled:opacity-40" disabled>Send Back</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Build the UI shell
  buildUI();


  // --- DOM Refs ---
  const toggle = document.getElementById('mgmt-approval-toggle');
  const chevron = document.getElementById('mgmt-approval-chevron');
  const badge = document.getElementById('mgmt-approval-badge');
  const stats = document.getElementById('mgmt-approval-stats');
  const loadingEl = document.getElementById('mgmt-approval-loading');
  const contentEl = document.getElementById('mgmt-approval-content');
  const mgmtDocsEl = document.getElementById('mgmt-approval-mgmt-docs');
  const remarksEl = document.getElementById('mgmt-approval-remarks');
  const actionsEl = document.getElementById('mgmt-approval-actions');

  // Upload modal refs
  const uploadModal = document.getElementById('mgmt-upload-modal');
  const uploadForm = document.getElementById('mgmt-upload-form');
  const uploadDocId = document.getElementById('mgmt-upload-doc-id');
  const uploadDocName = document.getElementById('mgmt-upload-doc-name');
  const uploadFileInput = document.getElementById('mgmt-upload-file-input');
  const uploadDropZone = document.getElementById('mgmt-upload-drop-zone');
  const uploadFileSelected = document.getElementById('mgmt-upload-file-selected');
  const uploadRemarks = document.getElementById('mgmt-upload-remarks');
  const uploadSubmitBtn = document.getElementById('mgmt-upload-submit-btn');
  const uploadCancelBtn = document.getElementById('mgmt-upload-cancel-btn');
  const uploadCloseBtn = document.getElementById('mgmt-upload-modal-close');
  const uploadError = document.getElementById('mgmt-upload-error');

  // Approve modal refs
  const approveModal = document.getElementById('mgmt-approve-modal');
  const approveRemarks = document.getElementById('mgmt-approve-remarks');
  const approveConfirmBtn = document.getElementById('mgmt-approve-confirm-btn');
  const approveCancelBtn = document.getElementById('mgmt-approve-cancel-btn');
  const approveCloseBtn = document.getElementById('mgmt-approve-modal-close');

  // Send-back modal refs
  const sendBackModal = document.getElementById('mgmt-sendback-modal');
  const sendBackReason = document.getElementById('mgmt-sendback-reason');
  const sendBackConfirmBtn = document.getElementById('mgmt-sendback-confirm-btn');
  const sendBackCancelBtn = document.getElementById('mgmt-sendback-cancel-btn');
  const sendBackCloseBtn = document.getElementById('mgmt-sendback-modal-close');
  const sendBackError = document.getElementById('mgmt-sendback-error');

  // --- Collapse/Expand ---
  let isExpanded = true;
  function setExpanded(val) {
    isExpanded = val;
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (loadingEl && !loadingEl.classList.contains('hidden')) loadingEl.classList.toggle('hidden', !val);
    if (contentEl) contentEl.classList.toggle('hidden', !val);
  }
  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));

  // --- Load Data ---
  async function loadData() {
    try {
      // Load management review data (documents + enrichment including all_documents)
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load management review data');
      reviewData = await res.json();

      if (loadingEl) loadingEl.classList.add('hidden');
      if (contentEl) contentEl.classList.remove('hidden');
      renderAll();
    } catch (e) {
      console.error('[Management Approval] Load error:', e);
      if (loadingEl) loadingEl.innerHTML = '<p class="text-xs text-danger p-4">Failed to load Management Approval data.</p>';
    }
  }

  function renderAll() {
    renderHeader();
    renderMgmtDocs();
    renderRemarks();
    renderActions();
  }


  // --- Render Header ---
  function renderHeader() {
    if (!reviewData) return;
    const docCount = (reviewData.documents || []).length;
    if (stats) stats.textContent = `${docCount} mgmt doc${docCount !== 1 ? 's' : ''}`;
    if (badge && canEdit) {
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-500/15 text-orange-400';
      badge.textContent = 'Pending Approval';
      badge.classList.remove('hidden');
    }
  }

  function renderDocRow(doc) {
    let html = `<div class="py-2 px-2.5 flex items-center justify-between group">`;
    html += `<div class="min-w-0 mr-2 flex-1">`;
    html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
    html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size || 0)} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p>`;
    html += `</div>`;
    html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
    html += `<a href="${DOC_BASE_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Preview">Preview</a>`;
    html += `<a href="${DOC_BASE_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Download">Download</a>`;
    if (canEdit) {
      html += `<button onclick="window._mgmtApprovalReplace('${doc.id}','${esc(doc.document_name || '')}','${esc(doc.remarks || '')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
      html += `<button onclick="window._mgmtApprovalDelete('${doc.id}','${esc(doc.document_name || doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
    }
    html += `</div></div>`;
    return html;
  }


  // --- Render Management Documents (with upload capability) ---
  function renderMgmtDocs() {
    if (!mgmtDocsEl) return;
    const docs = reviewData ? (reviewData.documents || []) : [];

    let html = `<div class="flex items-center justify-between mb-2">`;
    html += `<p class="text-xs font-semibold text-text-primary">📎 Management Documents</p>`;
    if (canEdit) {
      html += `<button id="mgmt-add-doc-btn" class="px-3 py-1.5 bg-primary text-white text-[10px] font-semibold rounded-lg hover:bg-primary/90 transition-colors">+ Add Document</button>`;
    }
    html += `</div>`;

    if (docs.length === 0) {
      html += '<p class="text-xs text-text-muted italic py-2">No management documents uploaded yet.</p>';
    } else {
      html += `<div class="divide-y divide-border/20 bg-surface-elevated/30 rounded-lg">`;
      for (const doc of docs) {
        html += renderDocRow(doc);
      }
      html += `</div>`;
    }

    mgmtDocsEl.innerHTML = html;

    // Bind add button
    const addBtn = document.getElementById('mgmt-add-doc-btn');
    if (addBtn) addBtn.addEventListener('click', () => openUploadModal(null, '', ''));
  }

  // --- Render Management Remarks ---
  function renderRemarks() {
    if (!remarksEl) return;
    if (!canEdit) {
      remarksEl.innerHTML = '';
      return;
    }

    let html = `<p class="text-xs font-semibold text-text-primary mb-2">📝 Management Remarks</p>`;
    html += `<textarea id="mgmt-remarks-textarea" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-primary resize-none" placeholder="Add your remarks or observations about this RFQ..."></textarea>`;
    html += `<div class="flex justify-end mt-1.5">`;
    html += `<button id="mgmt-save-remarks-btn" class="px-3 py-1.5 bg-surface-elevated border border-border text-text-primary text-[10px] font-semibold rounded-lg hover:bg-surface-card transition-colors">Save Remarks</button>`;
    html += `</div>`;
    remarksEl.innerHTML = html;

    // Bind save remarks
    const saveBtn = document.getElementById('mgmt-save-remarks-btn');
    const textarea = document.getElementById('mgmt-remarks-textarea');
    if (saveBtn && textarea) {
      saveBtn.addEventListener('click', async () => {
        const comment = textarea.value.trim();
        if (!comment) return;
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        try {
          const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'clarification', comment }),
          });
          if (!res.ok) throw new Error('Failed to save');
          saveBtn.textContent = '✓ Saved';
          textarea.value = '';
          setTimeout(() => { saveBtn.textContent = 'Save Remarks'; saveBtn.disabled = false; }, 2000);
        } catch {
          saveBtn.textContent = 'Save Remarks';
          saveBtn.disabled = false;
          alert('Failed to save remarks.');
        }
      });
    }
  }

  // --- Render Action Buttons ---
  function renderActions() {
    if (!actionsEl) return;
    if (!canEdit) {
      actionsEl.innerHTML = '<p class="text-xs text-text-muted italic">You have read-only access to this approval step.</p>';
      return;
    }

    let html = `<div class="flex items-center gap-2 flex-wrap">`;
    html += `<button id="mgmt-approve-btn" class="px-4 py-2.5 rounded-lg text-xs font-semibold bg-success text-white hover:bg-success/90 transition-colors">✓ Approve & Continue</button>`;
    html += `<button id="mgmt-sendback-commercial-btn" class="px-4 py-2.5 rounded-lg text-xs font-semibold bg-warning/15 text-warning border border-warning/30 hover:bg-warning/25 transition-colors">↩ Send Back to Commercial</button>`;
    html += `<button id="mgmt-sendback-pd-btn" class="px-4 py-2.5 rounded-lg text-xs font-semibold bg-warning/15 text-warning border border-warning/30 hover:bg-warning/25 transition-colors">↩ Send Back to Product Dev</button>`;
    html += `</div>`;
    html += `<p class="text-[10px] text-text-muted mt-2">Approve & Continue will advance the workflow to the next step (Commercial → Quote Preparation).</p>`;
    actionsEl.innerHTML = html;

    // Bind action buttons
    const approveBtn = document.getElementById('mgmt-approve-btn');
    const sendBackCommBtn = document.getElementById('mgmt-sendback-commercial-btn');
    const sendBackPdBtn = document.getElementById('mgmt-sendback-pd-btn');

    if (approveBtn) approveBtn.addEventListener('click', () => openApproveModal());
    if (sendBackCommBtn) sendBackCommBtn.addEventListener('click', () => openSendBackModal('customer_pricing'));
    if (sendBackPdBtn) sendBackPdBtn.addEventListener('click', () => openSendBackModal('product_development'));
  }


  // --- Upload Modal Logic ---
  function openUploadModal(replaceDocId, existingName, existingRemarks) {
    isReplaceMode = !!replaceDocId;
    if (uploadDocId) uploadDocId.value = replaceDocId || '';
    if (uploadDocName) uploadDocName.value = existingName || '';
    if (uploadRemarks) uploadRemarks.value = existingRemarks || '';
    selectedFile = null;
    if (uploadFileInput) uploadFileInput.value = '';
    if (uploadFileSelected) uploadFileSelected.classList.add('hidden');
    if (uploadError) uploadError.classList.add('hidden');
    const title = document.getElementById('mgmt-upload-modal-title');
    if (title) title.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document';
    if (uploadSubmitBtn) uploadSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload';
    updateUploadState();
    if (uploadModal) uploadModal.classList.remove('hidden');
    if (uploadDocName) uploadDocName.focus();
  }

  function closeUploadModal() {
    if (uploadModal) uploadModal.classList.add('hidden');
    selectedFile = null;
    isReplaceMode = false;
  }

  function updateUploadState() {
    if (!uploadSubmitBtn || !uploadDocName) return;
    const hasName = uploadDocName.value.trim().length > 0;
    uploadSubmitBtn.disabled = !(hasName && (isReplaceMode || !!selectedFile));
  }

  function selectFile(file) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXT.has(ext)) { if (uploadError) { uploadError.textContent = `File type .${ext} not allowed.`; uploadError.classList.remove('hidden'); } return; }
    if (file.size > MAX_SIZE) { if (uploadError) { uploadError.textContent = 'File too large (max 50 MB).'; uploadError.classList.remove('hidden'); } return; }
    selectedFile = file;
    if (uploadFileSelected) { uploadFileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; uploadFileSelected.classList.remove('hidden'); }
    if (uploadError) uploadError.classList.add('hidden');
    updateUploadState();
  }

  // Upload modal event listeners
  if (uploadDropZone) {
    uploadDropZone.addEventListener('click', () => uploadFileInput && uploadFileInput.click());
    uploadDropZone.addEventListener('dragover', e => { e.preventDefault(); uploadDropZone.classList.add('border-primary', 'bg-primary/5'); });
    uploadDropZone.addEventListener('dragleave', () => uploadDropZone.classList.remove('border-primary', 'bg-primary/5'));
    uploadDropZone.addEventListener('drop', e => { e.preventDefault(); uploadDropZone.classList.remove('border-primary', 'bg-primary/5'); if (e.dataTransfer?.files?.[0]) selectFile(e.dataTransfer.files[0]); });
  }
  if (uploadFileInput) uploadFileInput.addEventListener('change', () => { if (uploadFileInput.files?.[0]) selectFile(uploadFileInput.files[0]); });
  if (uploadDocName) uploadDocName.addEventListener('input', updateUploadState);
  if (uploadCloseBtn) uploadCloseBtn.addEventListener('click', closeUploadModal);
  if (uploadCancelBtn) uploadCancelBtn.addEventListener('click', closeUploadModal);
  if (uploadModal) uploadModal.addEventListener('click', e => { if (e.target === uploadModal) closeUploadModal(); });

  if (uploadForm) {
    uploadForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (uploadError) uploadError.classList.add('hidden');
      if (uploadSubmitBtn) { uploadSubmitBtn.disabled = true; uploadSubmitBtn.textContent = 'Uploading...'; }
      try {
        const fd = new FormData();
        fd.append('document_name', uploadDocName.value.trim());
        fd.append('remarks', (uploadRemarks ? uploadRemarks.value.trim() : ''));
        if (isReplaceMode) {
          fd.append('document_id', uploadDocId.value);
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
        await loadData();
      } catch (err) {
        if (uploadError) { uploadError.textContent = err.message || 'Failed'; uploadError.classList.remove('hidden'); }
      } finally {
        if (uploadSubmitBtn) { uploadSubmitBtn.disabled = false; uploadSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload'; }
      }
    });
  }

  // --- Approve Modal Logic ---
  function openApproveModal() {
    if (approveRemarks) approveRemarks.value = '';
    if (approveModal) approveModal.classList.remove('hidden');
  }

  function closeApproveModal() {
    if (approveModal) approveModal.classList.add('hidden');
  }

  if (approveCloseBtn) approveCloseBtn.addEventListener('click', closeApproveModal);
  if (approveCancelBtn) approveCancelBtn.addEventListener('click', closeApproveModal);
  if (approveModal) approveModal.addEventListener('click', e => { if (e.target === approveModal) closeApproveModal(); });

  if (approveConfirmBtn) {
    approveConfirmBtn.addEventListener('click', async () => {
      approveConfirmBtn.disabled = true;
      approveConfirmBtn.textContent = 'Approving...';
      try {
        const remarks = approveRemarks ? approveRemarks.value.trim() : '';
        const res = await fetch(WORKFLOW_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'approve', remarks }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Approval failed');
        }
        approveConfirmBtn.textContent = '✓ Approved';
        setTimeout(() => window.location.reload(), 1000);
      } catch (e) {
        alert(e.message || 'Failed to approve.');
        approveConfirmBtn.disabled = false;
        approveConfirmBtn.textContent = 'Confirm Approval';
      }
    });
  }

  // --- Send Back Modal Logic ---
  function openSendBackModal(preselectedTarget) {
    if (sendBackReason) sendBackReason.value = '';
    if (sendBackError) sendBackError.classList.add('hidden');
    if (preselectedTarget) {
      const radio = document.querySelector(`input[name="mgmt-sb-target"][value="${preselectedTarget}"]`);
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

  if (sendBackCloseBtn) sendBackCloseBtn.addEventListener('click', closeSendBackModal);
  if (sendBackCancelBtn) sendBackCancelBtn.addEventListener('click', closeSendBackModal);
  if (sendBackModal) sendBackModal.addEventListener('click', e => { if (e.target === sendBackModal) closeSendBackModal(); });
  if (sendBackReason) sendBackReason.addEventListener('input', updateSendBackState);

  if (sendBackConfirmBtn) {
    sendBackConfirmBtn.addEventListener('click', async () => {
      const reason = sendBackReason ? sendBackReason.value.trim() : '';
      if (!reason) { if (sendBackError) { sendBackError.textContent = 'Reason is required.'; sendBackError.classList.remove('hidden'); } return; }

      const targetRadio = document.querySelector('input[name="mgmt-sb-target"]:checked');
      const target = targetRadio ? targetRadio.value : 'customer_pricing';
      const action = target === 'product_development' ? 'send_back_pd' : 'reject';

      sendBackConfirmBtn.disabled = true;
      sendBackConfirmBtn.textContent = 'Sending...';
      if (sendBackError) sendBackError.classList.add('hidden');

      try {
        const res = await fetch(WORKFLOW_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, reason }),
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

  // Also hook into the header send-back buttons (if present)
  document.querySelectorAll('.mgmt-header-sendback').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-sendback-target');
      openSendBackModal(target);
    });
  });

  // --- Global Handlers (for inline onclick in doc rows) ---
  window._mgmtApprovalReplace = (docId, docName, remarks) => openUploadModal(docId, docName, remarks);
  window._mgmtApprovalDelete = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"? This cannot be undone.`)) return;
    try {
      const r = await fetch(API_URL, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: docId }) });
      if (!r.ok) { const err = await r.json(); alert(err.error || 'Delete failed'); return; }
      await loadData();
    } catch { alert('Delete failed.'); }
  };

  // --- Init ---
  loadData();
})();
