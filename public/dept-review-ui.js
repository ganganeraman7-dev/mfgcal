// Generic Department Review Documents - Upload/Manage UI
// Supports multiple instances on the same page via data attributes.
// Usage: Add data-dept-review-section attribute to a section element with:
//   data-rfq-id, data-can-edit, data-dept-slug, data-dept-name, data-dept-id
(function() {
  const sections = document.querySelectorAll('[data-dept-review-section]');
  if (!sections.length) return;

  // Shared utilities
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  function initDeptReview(section) {
    // Read configuration from data attributes
    const rfqId = section.dataset.rfqId;
    const canEdit = section.dataset.canEdit === 'true';
    const deptSlug = section.dataset.deptSlug;
    const deptName = section.dataset.deptName;
    const deptId = section.dataset.deptId;

    if (!rfqId || !deptSlug || !deptName || !deptId) return;

    const API_URL = `/workspace/rfqs/${rfqId}/documents/${deptSlug}/`;
    const DOC_URL = `/workspace/rfqs/${rfqId}/documents/`;

    // Instance state
    let data = null;
    let selectedFile = null;
    let isReplaceMode = false;

    // Scoped DOM queries - all queries are scoped to this section
    function q(selector) { return section.querySelector(selector); }

    const docList = q(`#dept-${deptId}-doc-list`);
    if (!docList) return;

    const toggle = q(`#dept-${deptId}-toggle`);
    const chevron = q(`#dept-${deptId}-chevron`);
    const expanded = q(`#dept-${deptId}-expanded`);
    const collapsedSummary = q(`#dept-${deptId}-collapsed-summary`);
    const headerStats = q(`#dept-${deptId}-header-stats`);
    const headerBadge = q(`#dept-${deptId}-header-badge`);
    const csStatus = q(`#dept-${deptId}-cs-status`);
    const csDocs = q(`#dept-${deptId}-cs-docs`);
    const validationMsg = q(`#dept-${deptId}-validation-msg`);
    const addBtn = q(`#dept-${deptId}-add-btn`);
    const summarySection = q(`#dept-${deptId}-summary`);
    const summaryText = q(`#dept-${deptId}-summary-text`);
    const submitBtn = q(`#dept-${deptId}-submit-btn`);
    const modal = q(`#dept-${deptId}-upload-modal`);
    const modalTitle = q(`#dept-${deptId}-modal-title`);
    const form = q(`#dept-${deptId}-upload-form`);
    const docIdInput = q(`#dept-${deptId}-doc-id`);
    const docNameInput = q(`#dept-${deptId}-doc-name`);
    const fileInput = q(`#dept-${deptId}-file-input`);
    const dropZone = q(`#dept-${deptId}-drop-zone`);
    const fileSelected = q(`#dept-${deptId}-file-selected`);
    const remarksInput = q(`#dept-${deptId}-remarks`);
    const modalSubmitBtn = q(`#dept-${deptId}-submit-upload-btn`);
    const cancelBtn = q(`#dept-${deptId}-cancel-btn`);
    const closeBtn = q(`#dept-${deptId}-modal-close`);
    const errorEl = q(`#dept-${deptId}-upload-error`);

    // --- Collapse/Expand ---
    const storageKey = `dept_${deptId}_review_expanded`;
    let isExpanded = sessionStorage.getItem(storageKey) !== 'false';

    function setExpanded(val) {
      isExpanded = val;
      sessionStorage.setItem(storageKey, val ? 'true' : 'false');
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
        data = await res.json();
        renderAll();
      } catch (e) {
        docList.innerHTML = `<p class="text-xs text-danger p-4">Failed to load ${esc(deptName)} documents.</p>`;
      }
    }

    function renderAll() {
      renderDocuments();
      renderHeader();
      renderValidation();
      renderSummary();
    }

    // --- Render Header ---
    function renderHeader() {
      if (!data) return;
      const v = data.validation;
      if (headerStats) headerStats.textContent = `${v.document_count} Document${v.document_count !== 1 ? 's' : ''}`;

      if (headerBadge) {
        if (v.is_locked) {
          headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-500/15 text-gray-400';
          headerBadge.textContent = '🔒 Submitted';
        } else if (v.is_satisfied) {
          headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/15 text-success';
          headerBadge.textContent = '✓ Ready';
        } else {
          headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/15 text-warning';
          headerBadge.textContent = '⚠ Required';
        }
        headerBadge.classList.remove('hidden');
      }

      if (csStatus) {
        if (v.is_locked) {
          csStatus.innerHTML = '<span class="text-gray-400 font-medium">🔒 Review Submitted — Documents Locked</span>';
        } else if (v.is_satisfied) {
          csStatus.innerHTML = '<span class="text-success font-medium">✓ Ready to Submit Review</span>';
        } else {
          csStatus.innerHTML = '<span class="text-warning font-medium">⚠ Documents Required</span>';
        }
      }
      if (csDocs) csDocs.textContent = `${v.document_count} Uploaded`;
    }

    // --- Render Documents ---
    function renderDocuments() {
      if (!data) return;
      const docs = data.documents;
      const v = data.validation;

      if (docs.length === 0) {
        docList.innerHTML = `<p class="px-4 py-6 text-xs text-text-muted italic text-center">No ${esc(deptName)} documents uploaded yet.</p>`;
        return;
      }

      // Use a unique global function name per dept for inline onclick handlers
      const replaceFn = `_deptReviewReplaceDoc_${deptId}`;
      const deleteFn = `_deptReviewDeleteDoc_${deptId}`;

      let html = '<div class="divide-y divide-border/20">';
      for (const doc of docs) {
        html += `<div class="px-4 py-2.5 flex items-center justify-between group">`;
        html += `<div class="min-w-0 mr-2 flex-1">`;
        html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
        html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name || '')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p>`;
        html += `</div>`;
        html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
        html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Preview">Preview</a>`;
        html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Download">Download</a>`;
        if (canEdit && !v.is_locked) {
          html += `<button onclick="window.${replaceFn}('${doc.id}','${esc(doc.document_name || '')}','${esc(doc.remarks || '')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
          html += `<button onclick="window.${deleteFn}('${doc.id}','${esc(doc.document_name || doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
        }
        html += `</div></div>`;
      }
      html += '</div>';
      docList.innerHTML = html;
    }

    // --- Render Validation ---
    function renderValidation() {
      if (!data) return;
      const v = data.validation;

      if (validationMsg) {
        if (v.is_locked) {
          validationMsg.classList.add('hidden');
        } else if (!v.is_satisfied) {
          validationMsg.classList.remove('hidden');
          validationMsg.textContent = `Please upload at least one ${deptName} document before submitting your review.`;
        } else {
          validationMsg.classList.add('hidden');
        }
      }

      // Control the Complete Review button state
      if (submitBtn) {
        if (v.is_locked) {
          submitBtn.disabled = true;
          submitBtn.title = 'Review already submitted';
        } else if (!v.is_satisfied) {
          submitBtn.disabled = true;
          submitBtn.title = 'Upload at least one document before submitting';
        } else {
          submitBtn.disabled = false;
          submitBtn.title = '';
        }
      }

      // Control add button visibility
      if (addBtn) {
        if (v.is_locked || !canEdit) {
          addBtn.classList.add('hidden');
        } else {
          addBtn.classList.remove('hidden');
        }
      }
    }

    // --- Render Submission Summary ---
    function renderSummary() {
      if (!data) return;
      const v = data.validation;

      if (summarySection) {
        if (v.document_count > 0) {
          summarySection.classList.remove('hidden');
          if (summaryText) {
            summaryText.textContent = `${deptName} — ${v.document_count} Document${v.document_count !== 1 ? 's' : ''}`;
          }
        } else {
          summarySection.classList.add('hidden');
        }
      }
    }

    // --- Modal Logic ---
    function openModal(replaceDocId, existingName, existingRemarks) {
      isReplaceMode = !!replaceDocId;
      if (docIdInput) docIdInput.value = replaceDocId || '';
      if (docNameInput) docNameInput.value = existingName || '';
      if (remarksInput) remarksInput.value = existingRemarks || '';
      selectedFile = null;
      if (fileInput) fileInput.value = '';
      if (fileSelected) fileSelected.classList.add('hidden');
      if (errorEl) errorEl.classList.add('hidden');
      if (modalTitle) modalTitle.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document';
      if (modalSubmitBtn) modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload';
      updateSubmitState();
      if (modal) modal.classList.remove('hidden');
      if (docNameInput) docNameInput.focus();
    }

    function closeModal() {
      if (modal) modal.classList.add('hidden');
      selectedFile = null;
      isReplaceMode = false;
    }

    function updateSubmitState() {
      if (!modalSubmitBtn || !docNameInput) return;
      const hasName = docNameInput.value.trim().length > 0;
      modalSubmitBtn.disabled = !(hasName && (isReplaceMode || !!selectedFile));
    }

    // --- Drop Zone & File Input ---
    if (dropZone) {
      dropZone.addEventListener('click', () => fileInput && fileInput.click());
      dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-primary', 'bg-primary/5'); });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-primary', 'bg-primary/5'));
      dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('border-primary', 'bg-primary/5'); if (e.dataTransfer?.files?.[0]) selectFile(e.dataTransfer.files[0]); });
    }
    if (fileInput) fileInput.addEventListener('change', () => { if (fileInput.files?.[0]) selectFile(fileInput.files[0]); });
    if (docNameInput) docNameInput.addEventListener('input', updateSubmitState);

    function selectFile(file) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXT.has(ext)) { if (errorEl) { errorEl.textContent = `File type .${ext} not allowed.`; errorEl.classList.remove('hidden'); } return; }
      if (file.size > MAX_SIZE) { if (errorEl) { errorEl.textContent = 'File too large (max 50 MB).'; errorEl.classList.remove('hidden'); } return; }
      selectedFile = file;
      if (fileSelected) { fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; fileSelected.classList.remove('hidden'); }
      if (errorEl) errorEl.classList.add('hidden');
      updateSubmitState();
    }

    // --- Modal Close ---
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

    // --- Form Submit ---
    if (form) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (errorEl) errorEl.classList.add('hidden');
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
          closeModal();
          await loadData();
        } catch (err) {
          if (errorEl) { errorEl.textContent = err.message || 'Failed'; errorEl.classList.remove('hidden'); }
        } finally {
          if (modalSubmitBtn) { modalSubmitBtn.disabled = false; modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload'; }
        }
      });
    }

    // --- Global Handlers (exposed per department) ---
    window[`_deptReviewAddDoc_${deptId}`] = () => openModal(null, '', '');
    window[`_deptReviewReplaceDoc_${deptId}`] = (docId, docName, remarks) => openModal(docId, docName, remarks);
    window[`_deptReviewDeleteDoc_${deptId}`] = async (docId, docName) => {
      if (!confirm(`Delete "${docName}"?`)) return;
      try {
        const r = await fetch(API_URL, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: docId }) });
        if (!r.ok) { alert((await r.json()).error || 'Delete failed'); return; }
        await loadData();
      } catch { alert('Delete failed.'); }
    };

    // --- Init ---
    setExpanded(isExpanded);
    loadData();
  }

  // Initialize all department review sections found on the page
  sections.forEach(initDeptReview);
})();
