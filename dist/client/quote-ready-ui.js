// Quote Ready Documents & Submission UI
(function() {
  const section = document.getElementById('quote-ready-docs-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const rfqStatus = section.dataset.rfqStatus;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/quote-ready`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let qrData = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // --- Utilities ---
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
  function formatNumber(n) { if (!n) return '0'; return Number(n).toLocaleString('en-IN'); }
  function spinner() { return '<svg class="animate-spin h-4 w-4 inline-block mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>'; }

  // --- DOM Refs ---
  const toggle = document.getElementById('quote-ready-toggle');
  const chevron = document.getElementById('quote-ready-chevron');
  const expanded = document.getElementById('quote-ready-expanded');
  const collapsedSummary = document.getElementById('quote-ready-collapsed-summary');
  const headerStats = document.getElementById('quote-ready-header-stats');
  const headerBadge = document.getElementById('quote-ready-header-badge');
  const csStatus = document.getElementById('quote-ready-cs-status');
  const contentArea = document.getElementById('quote-ready-content');

  // --- Collapse/Expand ---
  let isExpanded = true;
  function setExpanded(val) {
    isExpanded = val;
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (expanded) expanded.classList.toggle('hidden', !val);
    if (collapsedSummary) collapsedSummary.classList.toggle('hidden', val);
  }
  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));

  // --- Load Data ---
  async function loadData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      qrData = await res.json();
      render();
    } catch (e) {
      if (contentArea) contentArea.innerHTML = '<p class="text-xs text-danger p-4">Failed to load Quote Ready data.</p>';
    }
  }

  // --- Main Render ---
  function render() {
    if (!qrData) return;
    renderHeader();
    renderContent();
  }

  // --- Header ---
  function renderHeader() {
    if (!qrData) return;
    const v = qrData.verification;
    if (headerStats) headerStats.textContent = `${v.document_count} Document${v.document_count !== 1 ? 's' : ''}`;
    if (headerBadge) {
      if (v.is_locked) {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-500/15 text-gray-400';
        headerBadge.textContent = '🔒 Submitted';
      } else if (v.all_passed) {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/15 text-success';
        headerBadge.textContent = '✓ Ready';
      } else {
        headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/15 text-warning';
        headerBadge.textContent = '⚠ Incomplete';
      }
      headerBadge.classList.remove('hidden');
    }
    if (csStatus) {
      if (v.is_locked) {
        csStatus.innerHTML = '<span class="text-gray-400 font-medium">🔒 Quote Submitted to Customer — Documents Locked</span>';
      } else if (v.all_passed) {
        csStatus.innerHTML = '<span class="text-success font-medium">✓ Ready to Submit Quote to Customer</span>';
      } else {
        csStatus.innerHTML = '<span class="text-warning font-medium">⚠ Complete all requirements before submission</span>';
      }
    }
  }



  // --- Render Content ---
  function renderContent() {
    if (!qrData || !contentArea) return;
    const v = qrData.verification;
    const q = qrData.quote_info;

    let html = '';

    // Approval Info Banner
    if (qrData.approval_info && qrData.approval_info.approved_at) {
      html += `<div class="px-4 py-2.5 bg-success/5 border-b border-success/20">
        <p class="text-xs text-success font-medium">✓ Management Approved${qrData.approval_info.approved_by ? ' by ' + esc(qrData.approval_info.approved_by) : ''} — ${fmtDate(qrData.approval_info.approved_at)}</p>
      </div>`;
    }

    // Verification Checklist
    html += `<div class="px-4 py-3 border-b border-border/20">
      <p class="text-xs font-semibold text-text-primary mb-2">Final Verification Checklist</p>
      <div class="space-y-1.5">`;
    const checks = [
      { key: 'management_approval', label: 'Management Approval Completed' },
      { key: 'final_document_available', label: 'Final Quote Document Available' },
      { key: 'quote_value_entered', label: 'Quote Value Entered' },
      { key: 'currency_selected', label: 'Currency Selected' },
      { key: 'submission_date_ready', label: 'Quote Submission Date Ready' },
      { key: 'customer_verified', label: 'Customer Information Verified' },
    ];
    for (const c of checks) {
      const passed = v[c.key];
      html += `<div class="text-xs ${passed ? 'text-text-primary' : 'text-text-muted'}">
        <span class="mr-2">${passed ? '<span class="text-success">✓</span>' : '<span class="text-text-muted">○</span>'}</span>${esc(c.label)}
      </div>`;
    }
    html += `</div>`;
    if (!v.all_passed && !v.is_locked) {
      html += `<p class="mt-2 text-xs text-warning bg-warning/10 border border-warning/20 rounded-lg px-3 py-2">Please complete all quotation requirements before submitting the quotation to the customer.</p>`;
    }
    html += `</div>`;

    // Documents Section
    html += `<div class="px-4 py-3 border-b border-border/20">
      <div class="flex items-center justify-between mb-2">
        <p class="text-xs font-semibold text-text-primary">Final Quotation Documents</p>
        ${canEdit && !v.is_locked ? '<button type="button" id="qr-add-btn" class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors">+ Add Document</button>' : ''}
      </div>
      <div id="qr-doc-list">${renderDocList()}</div>
    </div>`;

    // Submitted State
    if (v.is_locked && qrData.quote_submitted_at) {
      html += `<div class="px-4 py-3 bg-success/5 border-b border-success/20">
        <p class="text-xs font-semibold text-success mb-1">✓ Quotation Submitted to Customer</p>
        <p class="text-[10px] text-text-muted">Submitted on ${fmtDate(qrData.quote_submitted_at)}</p>
      </div>`;
    }

    // Submit Button
    if (canEdit && !v.is_locked) {
      html += `<div class="px-4 py-3">
        <button type="button" id="qr-submit-btn" ${!v.all_passed ? 'disabled' : ''} class="w-full px-4 py-2.5 bg-success hover:bg-success/90 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed">📤 Submit Quote to Customer</button>
      </div>`;
    }

    contentArea.innerHTML = html;

    // Attach event listeners
    const addBtn = document.getElementById('qr-add-btn');
    if (addBtn) addBtn.addEventListener('click', openAddModal);

    const submitBtn = document.getElementById('qr-submit-btn');
    if (submitBtn) submitBtn.addEventListener('click', handleSubmitQuote);
  }



  // --- Render Document List ---
  function renderDocList() {
    if (!qrData) return '';
    const docs = qrData.documents;
    const v = qrData.verification;

    if (docs.length === 0) {
      return '<p class="py-4 text-xs text-text-muted italic text-center">No additional Quote Ready documents uploaded yet.</p>';
    }

    let html = '<div class="divide-y divide-border/20">';
    for (const doc of docs) {
      html += `<div class="py-2.5 flex items-center justify-between group">`;
      html += `<div class="min-w-0 mr-2 flex-1">`;
      html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
      html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name || '')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p>`;
      html += `</div>`;
      html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
      html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Preview</a>`;
      html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Download</a>`;
      if (canEdit && !v.is_locked) {
        html += `<button data-action="replace" data-id="${doc.id}" data-name="${esc(doc.document_name || '')}" data-remarks="${esc(doc.remarks || '')}" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
        html += `<button data-action="delete" data-id="${doc.id}" data-name="${esc(doc.document_name || doc.original_name)}" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
      }
      html += `</div></div>`;
    }
    html += '</div>';
    return html;
  }

  // --- Document Action Delegation ---
  document.addEventListener('click', function(e) {
    const replaceBtn = e.target.closest('[data-action="replace"]');
    if (replaceBtn && replaceBtn.closest('#quote-ready-docs-section')) {
      openReplaceModal(replaceBtn.dataset.id, replaceBtn.dataset.name, replaceBtn.dataset.remarks);
      return;
    }
    const deleteBtn = e.target.closest('[data-action="delete"]');
    if (deleteBtn && deleteBtn.closest('#quote-ready-docs-section')) {
      handleDelete(deleteBtn.dataset.id, deleteBtn.dataset.name);
      return;
    }
  });

  // --- Delete ---
  async function handleDelete(docId, docName) {
    if (!confirm(`Delete "${docName}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(API_URL, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: docId }),
      });
      if (!res.ok) { const err = await res.json(); alert(err.error || 'Delete failed'); return; }
      await loadData();
    } catch (e) {
      alert('Failed to delete document.');
    }
  }



  // --- Upload Modal ---
  function openAddModal() {
    isReplaceMode = false;
    selectedFile = null;
    showModal('Upload Document', '', '');
  }

  function openReplaceModal(docId, name, remarks) {
    isReplaceMode = true;
    selectedFile = null;
    showModal('Replace Document', name, remarks, docId);
  }

  function showModal(title, name, remarks, docId) {
    const modal = document.getElementById('qr-upload-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    const titleEl = document.getElementById('qr-modal-title');
    if (titleEl) titleEl.textContent = title;
    const nameInput = document.getElementById('qr-doc-name');
    if (nameInput) nameInput.value = name || '';
    const remarksInput = document.getElementById('qr-remarks');
    if (remarksInput) remarksInput.value = remarks || '';
    const docIdInput = document.getElementById('qr-doc-id');
    if (docIdInput) docIdInput.value = docId || '';
    const fileSelected = document.getElementById('qr-file-selected');
    if (fileSelected) { fileSelected.textContent = ''; fileSelected.classList.add('hidden'); }
    const errorEl = document.getElementById('qr-upload-error');
    if (errorEl) { errorEl.textContent = ''; errorEl.classList.add('hidden'); }
    const submitUploadBtn = document.getElementById('qr-submit-upload-btn');
    if (submitUploadBtn) submitUploadBtn.disabled = !isReplaceMode;
  }

  function closeModal() {
    const modal = document.getElementById('qr-upload-modal');
    if (modal) modal.classList.add('hidden');
    selectedFile = null;
  }

  // Modal events (delegated)
  document.addEventListener('click', function(e) {
    if (e.target.id === 'qr-modal-close' || e.target.id === 'qr-cancel-btn') { closeModal(); return; }
    if (e.target.id === 'qr-upload-modal' && e.target === e.currentTarget) { closeModal(); return; }
    const dropZone = document.getElementById('qr-drop-zone');
    if (dropZone && (e.target === dropZone || dropZone.contains(e.target))) {
      document.getElementById('qr-file-input')?.click();
    }
  });

  // File input change
  document.addEventListener('change', function(e) {
    if (e.target.id === 'qr-file-input') {
      handleFileSelect(e.target.files[0]);
    }
  });

  // Drag and drop
  document.addEventListener('dragover', function(e) {
    const dropZone = document.getElementById('qr-drop-zone');
    if (dropZone && dropZone.contains(e.target)) { e.preventDefault(); dropZone.classList.add('border-primary'); }
  });
  document.addEventListener('dragleave', function(e) {
    const dropZone = document.getElementById('qr-drop-zone');
    if (dropZone && dropZone.contains(e.target)) { dropZone.classList.remove('border-primary'); }
  });
  document.addEventListener('drop', function(e) {
    const dropZone = document.getElementById('qr-drop-zone');
    if (dropZone && dropZone.contains(e.target)) {
      e.preventDefault();
      dropZone.classList.remove('border-primary');
      if (e.dataTransfer.files.length > 0) handleFileSelect(e.dataTransfer.files[0]);
    }
  });

  function handleFileSelect(file) {
    if (!file) return;
    const errorEl = document.getElementById('qr-upload-error');
    const fileSelected = document.getElementById('qr-file-selected');
    const submitUploadBtn = document.getElementById('qr-submit-upload-btn');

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

  // Form submit
  document.addEventListener('submit', function(e) {
    if (e.target.id === 'qr-upload-form') {
      e.preventDefault();
      handleUpload();
    }
  });

  async function handleUpload() {
    const nameInput = document.getElementById('qr-doc-name');
    const remarksInput = document.getElementById('qr-remarks');
    const docIdInput = document.getElementById('qr-doc-id');
    const submitUploadBtn = document.getElementById('qr-submit-upload-btn');
    const errorEl = document.getElementById('qr-upload-error');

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
      const res = await fetch(API_URL, { method, body: formData });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Upload failed'); }
      closeModal();
      await loadData();
    } catch (e) {
      if (errorEl) { errorEl.textContent = e.message || 'Upload failed.'; errorEl.classList.remove('hidden'); }
    } finally {
      if (submitUploadBtn) { submitUploadBtn.disabled = false; submitUploadBtn.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document'; }
    }
  }



  // --- Submit Quote to Customer ---
  async function handleSubmitQuote() {
    if (!qrData || !qrData.verification.all_passed) return;

    const ok = confirm(
      'Submit Quote to Customer?\n\n' +
      '• RFQ will move to Quote Submitted stage\n' +
      '• All documents will be locked (read-only)\n' +
      '• Quote value will be finalized\n' +
      '• Submission date & time will be recorded\n\n' +
      'This action cannot be undone.'
    );
    if (!ok) return;

    const submitBtn = document.getElementById('qr-submit-btn');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = spinner() + 'Submitting...'; }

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
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '📤 Submit Quote to Customer'; }
    }
  }

  // --- Initialize ---
  loadData();
})();
