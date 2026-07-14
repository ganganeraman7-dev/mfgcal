// Material Review Documents - Upload/Manage UI
(function() {
  const section = document.getElementById('material-review-docs-section');
  if (!section) return;
  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const docList = document.getElementById('material-review-doc-list');
  if (!docList) return;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/material-review`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let materialData = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // DOM refs
  const toggle = document.getElementById('material-review-toggle');
  const chevron = document.getElementById('material-review-chevron');
  const expanded = document.getElementById('material-review-expanded');
  const collapsedSummary = document.getElementById('material-review-collapsed-summary');
  const headerStats = document.getElementById('material-review-header-stats');
  const headerBadge = document.getElementById('material-review-header-badge');
  const csStatus = document.getElementById('material-review-cs-status');
  const csDocs = document.getElementById('material-review-cs-docs');
  const validationMsg = document.getElementById('material-review-validation-msg');
  const addBtn = document.getElementById('material-review-add-btn');
  const summarySection = document.getElementById('material-review-summary');
  const summaryText = document.getElementById('material-review-summary-text');
  const submitBtn = document.getElementById('material-review-submit-btn') || document.getElementById('mfg-review-submit-btn');
  const modal = document.getElementById('material-review-upload-modal');
  const modalTitle = document.getElementById('material-review-modal-title');
  const form = document.getElementById('material-review-upload-form');
  const docIdInput = document.getElementById('material-review-doc-id');
  const docNameInput = document.getElementById('material-review-doc-name');
  const fileInput = document.getElementById('material-review-file-input');
  const dropZone = document.getElementById('material-review-drop-zone');
  const fileSelected = document.getElementById('material-review-file-selected');
  const remarksInput = document.getElementById('material-review-remarks');
  const modalSubmitBtn = document.getElementById('material-review-submit-upload-btn');
  const cancelBtn = document.getElementById('material-review-cancel-btn');
  const closeBtn = document.getElementById('material-review-modal-close');
  const errorEl = document.getElementById('material-review-upload-error');


  // --- Collapse/Expand ---
  let isExpanded = sessionStorage.getItem('material_review_expanded') !== 'false';

  function setExpanded(val) {
    isExpanded = val;
    sessionStorage.setItem('material_review_expanded', val ? 'true' : 'false');
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (expanded) expanded.classList.toggle('hidden', !val);
    if (collapsedSummary) collapsedSummary.classList.toggle('hidden', val);
  }

  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));

  // --- Load Data ---
  async function loadMaterialData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      materialData = await res.json();
      renderAll();
    } catch (e) {
      docList.innerHTML = '<p class="text-xs text-danger p-4">Failed to load Material documents.</p>';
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
    if (!materialData) return;
    const v = materialData.validation;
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
    if (!materialData) return;
    const docs = materialData.documents;
    const v = materialData.validation;

    if (docs.length === 0) {
      docList.innerHTML = '<p class="px-4 py-6 text-xs text-text-muted italic text-center">No Material documents uploaded yet.</p>';
      return;
    }

    let html = '<div class="divide-y divide-border/20">';
    for (const doc of docs) {
      html += `<div class="px-4 py-2.5 flex items-center justify-between group">`;
      html += `<div class="min-w-0 mr-2 flex-1">`;
      html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
      html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name||'')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · '+esc(doc.remarks) : ''}</p>`;
      html += `</div>`;
      html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
      html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Preview">Preview</a>`;
      html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded" title="Download">Download</a>`;
      if (canEdit && !v.is_locked) {
        html += `<button onclick="window._materialReviewReplaceDoc('${doc.id}','${esc(doc.document_name||'')}','${esc(doc.remarks||'')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
        html += `<button onclick="window._materialReviewDeleteDoc('${doc.id}','${esc(doc.document_name||doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
      }
      html += `</div></div>`;
    }
    html += '</div>';
    docList.innerHTML = html;
  }


  // --- Render Validation ---
  function renderValidation() {
    if (!materialData) return;
    const v = materialData.validation;

    if (validationMsg) {
      if (v.is_locked) {
        validationMsg.classList.add('hidden');
      } else if (!v.is_satisfied) {
        validationMsg.classList.remove('hidden');
        validationMsg.textContent = 'Please upload at least one Material document before submitting your review.';
      } else {
        validationMsg.classList.add('hidden');
      }
    }

    // Control the Complete Review button state
    if (submitBtn) {
      if (v.is_locked) {
        // Already submitted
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
    if (!materialData) return;
    const v = materialData.validation;

    if (summarySection) {
      if (v.document_count > 0) {
        summarySection.classList.remove('hidden');
        if (summaryText) {
          summaryText.textContent = `Material — ${v.document_count} Document${v.document_count !== 1 ? 's' : ''}`;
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
    if (docNameInput) { docNameInput.value = existingName || ''; docNameInput.placeholder = 'e.g. Material Feasibility Report, Material Selection Report'; }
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

  if (dropZone) {
    dropZone.addEventListener('click', () => fileInput && fileInput.click());
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-primary','bg-primary/5'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-primary','bg-primary/5'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('border-primary','bg-primary/5'); if(e.dataTransfer?.files?.[0]) selectFile(e.dataTransfer.files[0]); });
  }
  if (fileInput) fileInput.addEventListener('change', () => { if(fileInput.files?.[0]) selectFile(fileInput.files[0]); });
  if (docNameInput) docNameInput.addEventListener('input', updateSubmitState);

  function selectFile(file) {
    const ext = file.name.split('.').pop()?.toLowerCase()||'';
    if (!ALLOWED_EXT.has(ext)) { if(errorEl){ errorEl.textContent=`File type .${ext} not allowed.`; errorEl.classList.remove('hidden'); } return; }
    if (file.size > MAX_SIZE) { if(errorEl){ errorEl.textContent='File too large (max 50 MB).'; errorEl.classList.remove('hidden'); } return; }
    selectedFile = file;
    if (fileSelected) { fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; fileSelected.classList.remove('hidden'); }
    if (errorEl) errorEl.classList.add('hidden');
    updateSubmitState();
  }

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  if (modal) modal.addEventListener('click', e => { if(e.target===modal) closeModal(); });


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
          const r = await fetch(API_URL, {method:'PUT', body:fd});
          if (!r.ok) throw new Error((await r.json()).error||'Replace failed');
        } else {
          if (!selectedFile) throw new Error('Select a file');
          fd.append('file', selectedFile);
          const r = await fetch(API_URL, {method:'POST', body:fd});
          if (!r.ok) throw new Error((await r.json()).error||'Upload failed');
        }
        closeModal();
        await loadMaterialData();
      } catch(err) {
        if (errorEl) { errorEl.textContent=err.message||'Failed'; errorEl.classList.remove('hidden'); }
      } finally {
        if (modalSubmitBtn) { modalSubmitBtn.disabled=false; modalSubmitBtn.textContent=isReplaceMode?'Replace':'Upload'; }
      }
    });
  }

  // Global handlers
  window._materialReviewAddDoc = () => openModal(null, '', '');
  window._materialReviewReplaceDoc = (docId, docName, remarks) => openModal(docId, docName, remarks);
  window._materialReviewDeleteDoc = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"?`)) return;
    try {
      const r = await fetch(API_URL, {method:'DELETE', headers:{'Content-Type':'application/json'}, body:JSON.stringify({document_id:docId})});
      if (!r.ok) { alert((await r.json()).error||'Delete failed'); return; }
      await loadMaterialData();
    } catch { alert('Delete failed.'); }
  };

  // Utilities
  function fmtSize(b) { return b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB'; }
  function fmtDate(dt) { if(!dt) return ''; const d=new Date(dt.includes('Z')?dt:dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})+' '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}); }
  function esc(s) { const d=document.createElement('div'); d.textContent=s||''; return d.innerHTML; }

  // Init
  setExpanded(isExpanded);
  loadMaterialData();
})();
