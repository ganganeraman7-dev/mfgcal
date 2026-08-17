// Quote Preparation — Unified UI
// Combines: Commercial & Quotation form, Customer Pricing Documents, Validation Checklist, Submit Quote
(function() {
  const section = document.getElementById('quote-preparation-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const rfqStatus = section.dataset.rfqStatus;

  const DOC_API_URL = `/workspace/rfqs/${rfqId}/documents/quote-ready`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let docData = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // --- Utilities ---
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
  function spinner() { return '<svg class="animate-spin h-4 w-4 inline-block mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>'; }

  // --- DOM Refs ---
  const docsContainer = document.getElementById('qp-docs-container');
  const checklistContainer = document.getElementById('qp-checklist');
  const submitBtnContainer = document.getElementById('qp-submit-container');

  // --- Load Documents ---
  async function loadDocuments() {
    try {
      const res = await fetch(DOC_API_URL);
      if (!res.ok) throw new Error('Failed to load');
      docData = await res.json();
      renderDocuments();
      updateValidation();
    } catch (e) {
      if (docsContainer) docsContainer.innerHTML = '<p class="text-xs text-danger p-4">Failed to load documents.</p>';
    }
  }

  // --- Render Document List ---
  function renderDocuments() {
    if (!docsContainer || !docData) return;
    const docs = docData.documents || [];
    const isLocked = docData.verification?.is_locked;

    let html = '';

    // Header
    html += '<div class="flex items-center justify-between mb-3">';
    html += '<p class="text-xs text-text-muted">Upload Customer Pricing documents (Final Quotation, Cost Sheet, Cost Breakup, Commercial Terms, etc.).</p>';
    if (canEdit && !isLocked) {
      html += '<button type="button" id="qp-add-doc-btn" class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors shrink-0 ml-3">+ Add Document</button>';
    }
    html += '</div>';

    // Document list
    if (docs.length === 0) {
      html += '<div class="py-6 text-center border border-dashed border-border/50 rounded-lg">';
      html += '<svg class="w-8 h-8 mx-auto text-text-muted/50 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>';
      html += '<p class="text-xs text-text-muted">No Customer Pricing documents uploaded yet.</p>';
      html += '<p class="text-[10px] text-text-muted mt-1">At least one document is required before submission.</p>';
      html += '</div>';
    } else {
      html += '<div class="divide-y divide-border/30 border border-border/30 rounded-lg overflow-hidden">';
      for (const doc of docs) {
        html += '<div class="px-3 py-2.5 flex items-center justify-between group hover:bg-surface-elevated/30 transition-colors">';
        html += '<div class="min-w-0 mr-2 flex-1">';
        html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
        html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name || '')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p>`;
        html += '</div>';
        html += '<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">';
        html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Preview</a>`;
        html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Download</a>`;
        if (canEdit && !isLocked) {
          html += `<button data-action="qp-replace" data-id="${doc.id}" data-name="${esc(doc.document_name || '')}" data-remarks="${esc(doc.remarks || '')}" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
          html += `<button data-action="qp-delete" data-id="${doc.id}" data-name="${esc(doc.document_name || doc.original_name)}" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
        }
        html += '</div></div>';
      }
      html += '</div>';
    }

    // Locked banner
    if (isLocked) {
      html += '<div class="mt-3 px-3 py-2 bg-gray-500/10 border border-gray-500/20 rounded-lg">';
      html += '<p class="text-xs text-gray-400 font-medium">🔒 Documents locked — Quote has been submitted.</p>';
      html += '</div>';
    }

    docsContainer.innerHTML = html;

    // Attach Add button listener
    const addBtn = document.getElementById('qp-add-doc-btn');
    if (addBtn) addBtn.addEventListener('click', openAddModal);
  }

  // --- Validation Checklist ---
  async function updateValidation() {
    if (!checklistContainer || !submitBtnContainer) return;

    // Check quote info from the commercial-quotation API (data is persisted, not from form input)
    let hasQuoteFields = false;
    try {
      const cqRes = await fetch(`/workspace/rfqs/${rfqId}/documents/commercial-quotation`);
      if (cqRes.ok) {
        const cqData = await cqRes.json();
        hasQuoteFields = cqData.quoted_price != null && parseFloat(cqData.quoted_price) > 0;
      }
    } catch (e) {
      // Fallback: check if there's a visible quoted price in the summary
      hasQuoteFields = !!document.querySelector('#commercial-quotation-form .font-semibold');
    }

    // Check documents
    const docCount = docData?.documents?.length || 0;
    const hasDocuments = docCount >= 1;
    const isLocked = docData?.verification?.is_locked;

    // Render checklist
    let html = '<div class="space-y-2">';
    html += renderCheck(hasQuoteFields, 'Quote information completed', 'Quoted Price Per Unit is required. Save the draft first.');
    html += renderCheck(hasDocuments, 'At least one Customer Pricing document uploaded', `${docCount} document${docCount !== 1 ? 's' : ''} uploaded.`);
    html += '</div>';

    if (!hasQuoteFields || !hasDocuments) {
      html += '<p class="mt-3 text-xs text-warning bg-warning/10 border border-warning/20 rounded-lg px-3 py-2">Complete all requirements above before submitting the quote.</p>';
    }

    checklistContainer.innerHTML = html;

    // Render submit button
    const allPassed = hasQuoteFields && hasDocuments;
    if (canEdit && !isLocked) {
      submitBtnContainer.innerHTML = `
        <button type="button" id="qp-submit-quote-btn" ${!allPassed ? 'disabled' : ''} class="w-full px-4 py-2.5 bg-success hover:bg-success/90 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg>
          Submit Quote
        </button>
        <p class="text-[10px] text-text-muted text-center mt-2">${allPassed ? 'Ready to submit. RFQ will advance to Business Development.' : 'Complete all validation checks to enable submission.'}</p>
      `;
      const btn = document.getElementById('qp-submit-quote-btn');
      if (btn) btn.addEventListener('click', handleSubmitQuote);
    } else if (isLocked) {
      submitBtnContainer.innerHTML = `
        <div class="px-4 py-3 bg-success/5 border border-success/20 rounded-lg text-center">
          <p class="text-xs font-semibold text-success">✓ Quote Submitted</p>
          ${docData?.quote_submitted_at ? '<p class="text-[10px] text-text-muted mt-1">Submitted on ' + fmtDate(docData.quote_submitted_at) + '</p>' : ''}
        </div>
      `;
    } else {
      submitBtnContainer.innerHTML = '';
    }
  }

  function renderCheck(passed, label, detail) {
    return `<div class="flex items-start gap-2 ${passed ? 'text-text-primary' : 'text-text-muted'}">
      <span class="mt-0.5 shrink-0">${passed ? '<span class="text-success">✓</span>' : '<span class="text-text-muted">○</span>'}</span>
      <div>
        <p class="text-xs font-medium">${esc(label)}</p>
        <p class="text-[10px] ${passed ? 'text-text-muted' : 'text-text-muted/70'}">${esc(detail)}</p>
      </div>
    </div>`;
  }

  // --- Submit Quote ---
  async function handleSubmitQuote() {
    const ok = confirm(
      'Submit Quote to Business Development?\n\n' +
      '• RFQ will advance to Business Development\n' +
      '• All Customer Pricing documents will be locked (read-only)\n' +
      '• Quote value will be finalized\n' +
      '• Submission date & time will be recorded\n\n' +
      'This action cannot be undone.'
    );
    if (!ok) return;

    const btn = document.getElementById('qp-submit-quote-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = spinner() + 'Submitting...'; }

    try {
      const res = await fetch(WORKFLOW_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit_quote' }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Submission failed');
      }
      // Reload page to reflect new status
      window.location.reload();
    } catch (e) {
      alert(e.message || 'Failed to submit quote.');
      if (btn) { btn.disabled = false; btn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg> Submit Quote'; }
    }
  }

  // --- Document Upload Modal ---
  function openAddModal() {
    isReplaceMode = false;
    selectedFile = null;
    showModal('Upload Customer Pricing Document', '', '');
  }

  function openReplaceModal(docId, name, remarks) {
    isReplaceMode = true;
    selectedFile = null;
    showModal('Replace Document', name, remarks, docId);
  }

  function showModal(title, name, remarks, docId) {
    const modal = document.getElementById('qp-upload-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    const titleEl = document.getElementById('qp-modal-title');
    if (titleEl) titleEl.textContent = title;
    const nameInput = document.getElementById('qp-doc-name');
    if (nameInput) nameInput.value = name || '';
    const remarksInput = document.getElementById('qp-remarks');
    if (remarksInput) remarksInput.value = remarks || '';
    const docIdInput = document.getElementById('qp-doc-id');
    if (docIdInput) docIdInput.value = docId || '';
    const fileSelected = document.getElementById('qp-file-selected');
    if (fileSelected) { fileSelected.textContent = ''; fileSelected.classList.add('hidden'); }
    const errorEl = document.getElementById('qp-upload-error');
    if (errorEl) { errorEl.textContent = ''; errorEl.classList.add('hidden'); }
    const submitUploadBtn = document.getElementById('qp-submit-upload-btn');
    if (submitUploadBtn) submitUploadBtn.disabled = !isReplaceMode;
  }

  function closeModal() {
    const modal = document.getElementById('qp-upload-modal');
    if (modal) modal.classList.add('hidden');
    selectedFile = null;
  }

  function handleFileSelect(file) {
    if (!file) return;
    const errorEl = document.getElementById('qp-upload-error');
    const fileSelected = document.getElementById('qp-file-selected');
    const submitUploadBtn = document.getElementById('qp-submit-upload-btn');

    if (file.size > MAX_SIZE) {
      if (errorEl) { errorEl.textContent = 'File too large. Maximum 50 MB.'; errorEl.classList.remove('hidden'); }
      selectedFile = null;
      if (submitUploadBtn) submitUploadBtn.disabled = true;
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXT.has(ext)) {
      if (errorEl) { errorEl.textContent = `File type .${ext} not allowed.`; errorEl.classList.remove('hidden'); }
      selectedFile = null;
      if (submitUploadBtn) submitUploadBtn.disabled = true;
      return;
    }
    selectedFile = file;
    if (errorEl) errorEl.classList.add('hidden');
    if (fileSelected) { fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; fileSelected.classList.remove('hidden'); }
    if (submitUploadBtn) submitUploadBtn.disabled = false;
  }

  async function handleUpload() {
    const nameInput = document.getElementById('qp-doc-name');
    const remarksInput = document.getElementById('qp-remarks');
    const docIdInput = document.getElementById('qp-doc-id');
    const submitUploadBtn = document.getElementById('qp-submit-upload-btn');
    const errorEl = document.getElementById('qp-upload-error');

    const docName = nameInput?.value?.trim();
    if (!docName) { if (errorEl) { errorEl.textContent = 'Document name is required.'; errorEl.classList.remove('hidden'); } return; }
    if (!selectedFile && !isReplaceMode) { if (errorEl) { errorEl.textContent = 'Please select a file.'; errorEl.classList.remove('hidden'); } return; }

    if (submitUploadBtn) { submitUploadBtn.disabled = true; submitUploadBtn.innerHTML = spinner() + 'Uploading...'; }

    const formData = new FormData();
    formData.append('document_name', docName);
    if (remarksInput?.value) formData.append('remarks', remarksInput.value.trim());
    if (selectedFile) formData.append('file', selectedFile);

    let method = 'POST';
    if (isReplaceMode) {
      method = 'PUT';
      formData.append('document_id', docIdInput?.value || '');
    }

    try {
      const res = await fetch(DOC_API_URL, { method, body: formData });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Upload failed'); }
      closeModal();
      await loadDocuments();
    } catch (e) {
      if (errorEl) { errorEl.textContent = e.message || 'Upload failed.'; errorEl.classList.remove('hidden'); }
    } finally {
      if (submitUploadBtn) { submitUploadBtn.disabled = false; submitUploadBtn.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document'; }
    }
  }

  // --- Delete Document ---
  async function handleDelete(docId, docName) {
    if (!confirm(`Delete "${docName}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(DOC_API_URL, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: docId }),
      });
      if (!res.ok) { const err = await res.json(); alert(err.error || 'Delete failed'); return; }
      await loadDocuments();
    } catch (e) {
      alert('Failed to delete document.');
    }
  }

  // --- Event Delegation ---
  document.addEventListener('click', function(e) {
    // Modal close/cancel
    if (e.target.id === 'qp-modal-close' || e.target.id === 'qp-cancel-upload-btn') { closeModal(); return; }
    if (e.target.id === 'qp-upload-modal' && e.target === e.currentTarget) { closeModal(); return; }

    // Drop zone click
    const dropZone = document.getElementById('qp-drop-zone');
    if (dropZone && (e.target === dropZone || dropZone.contains(e.target))) {
      document.getElementById('qp-file-input')?.click();
      return;
    }

    // Replace button
    const replaceBtn = e.target.closest('[data-action="qp-replace"]');
    if (replaceBtn && replaceBtn.closest('#quote-preparation-section')) {
      openReplaceModal(replaceBtn.dataset.id, replaceBtn.dataset.name, replaceBtn.dataset.remarks);
      return;
    }

    // Delete button
    const deleteBtn = e.target.closest('[data-action="qp-delete"]');
    if (deleteBtn && deleteBtn.closest('#quote-preparation-section')) {
      handleDelete(deleteBtn.dataset.id, deleteBtn.dataset.name);
      return;
    }
  });

  // File input change
  document.addEventListener('change', function(e) {
    if (e.target.id === 'qp-file-input') {
      handleFileSelect(e.target.files[0]);
    }
  });

  // Drag and drop
  document.addEventListener('dragover', function(e) {
    const dropZone = document.getElementById('qp-drop-zone');
    if (dropZone && dropZone.contains(e.target)) { e.preventDefault(); dropZone.classList.add('border-primary'); }
  });
  document.addEventListener('dragleave', function(e) {
    const dropZone = document.getElementById('qp-drop-zone');
    if (dropZone && dropZone.contains(e.target)) { dropZone.classList.remove('border-primary'); }
  });
  document.addEventListener('drop', function(e) {
    const dropZone = document.getElementById('qp-drop-zone');
    if (dropZone && dropZone.contains(e.target)) {
      e.preventDefault();
      dropZone.classList.remove('border-primary');
      if (e.dataTransfer.files.length > 0) handleFileSelect(e.dataTransfer.files[0]);
    }
  });

  // Form submit
  document.addEventListener('submit', function(e) {
    if (e.target.id === 'qp-upload-form') {
      e.preventDefault();
      handleUpload();
    }
  });

  // --- Form Field Watchers (update validation on field changes) ---
  function attachFieldWatchers() {
    const fields = ['quoted_price'];
    for (const name of fields) {
      const el = document.querySelector(`[name="${name}"]`);
      if (el) {
        el.addEventListener('input', updateValidation);
        el.addEventListener('change', updateValidation);
      }
    }
  }

  // --- Edit form toggle ---
  const editBtn = document.getElementById('btn-edit-commercial-qp');
  const cancelBtn = document.getElementById('btn-cancel-commercial-qp');
  const summaryDiv = document.getElementById('commercial-summary-qp');
  const editForm = document.getElementById('commercial-edit-form-qp');

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      if (summaryDiv) summaryDiv.classList.add('hidden');
      if (editForm) editForm.classList.remove('hidden');
      attachFieldWatchers();
      updateValidation();
    });
  }
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      if (editForm) editForm.classList.add('hidden');
      if (summaryDiv) summaryDiv.classList.remove('hidden');
    });
  }

  // --- Initialize ---
  loadDocuments();
  attachFieldWatchers();

  // Re-validate after form save (page reload will handle this, but just in case)
  setTimeout(updateValidation, 500);
})();
