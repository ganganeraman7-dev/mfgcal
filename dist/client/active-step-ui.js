// Active Step Documents - Upload/Manage UI
// Renders for the current sequential workflow step owner when no specialized
// section (cost_entry, management_approval, quote_preparation) is available.
// Uses data attributes on #active-step-docs-section for configuration.
(function() {
  const section = document.getElementById('active-step-docs-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const deptSlug = section.dataset.deptSlug;
  const deptName = section.dataset.deptName;
  const sourceType = section.dataset.sourceType;

  if (!rfqId || !deptSlug || !deptName) return;

  // API URL: uses the generic [param].ts route or dept/[slug].ts route
  const API_URL = `/workspace/rfqs/${rfqId}/documents/${deptSlug}`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;

  // Shared utilities
  function fmtSize(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return ''; const d = new Date(dt.includes('Z') ? dt : dt + 'Z'); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  // State
  let data = null;
  let selectedFile = null;
  let isReplaceMode = false;

  // DOM refs
  const docList = document.getElementById('active-step-doc-list');
  const toggle = document.getElementById('active-step-toggle');
  const chevron = document.getElementById('active-step-chevron');
  const expanded = document.getElementById('active-step-expanded');
  const headerStats = document.getElementById('active-step-header-stats');
  const headerBadge = document.getElementById('active-step-header-badge');
  const validationMsg = document.getElementById('active-step-validation-msg');
  const addBtn = document.getElementById('active-step-add-btn');
  const checkDocIcon = document.getElementById('active-step-check-doc-icon');
  const checkDoc = document.getElementById('active-step-check-doc');
  const modal = document.getElementById('active-step-upload-modal');
  const form = document.getElementById('active-step-upload-form');
  const docIdInput = document.getElementById('active-step-doc-id');
  const docNameInput = document.getElementById('active-step-doc-name');
  const fileInput = document.getElementById('active-step-file-input');
  const dropZone = document.getElementById('active-step-drop-zone');
  const fileSelected = document.getElementById('active-step-file-selected');
  const remarksInput = document.getElementById('active-step-remarks');
  const modalSubmitBtn = document.getElementById('active-step-submit-upload-btn');
  const cancelBtn = document.getElementById('active-step-cancel-btn');
  const closeBtn = document.getElementById('active-step-modal-close');
  const errorEl = document.getElementById('active-step-upload-error');

  if (!docList) return;

  // --- Collapse/Expand ---
  let isExpanded = true; // Default expanded for active step
  const storageKey = `active_step_${deptSlug}_expanded`;
  const stored = sessionStorage.getItem(storageKey);
  if (stored === 'false') isExpanded = false;

  function setExpanded(val) {
    isExpanded = val;
    sessionStorage.setItem(storageKey, val ? 'true' : 'false');
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (expanded) expanded.classList.toggle('hidden', !val);
  }

  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));
  setExpanded(isExpanded);

  // --- Load Data ---
  async function loadData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to load documents');
      }
      data = await res.json();
      renderAll();
    } catch (e) {
      docList.innerHTML = `<p class="px-4 py-6 text-xs text-text-muted italic text-center">No documents yet. Upload your first document to begin.</p>`;
      updateChecklist(0);
    }
  }

  function renderAll() {
    renderDocuments();
    renderHeader();
    renderValidation();
    updateChecklist(data?.validation?.document_count || 0);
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
  }

  // --- Render Documents ---
  function renderDocuments() {
    if (!data) return;
    const docs = data.documents;
    const v = data.validation;

    if (docs.length === 0) {
      docList.innerHTML = `<p class="px-4 py-6 text-xs text-text-muted italic text-center">No ${esc(deptName)} documents uploaded yet. Click "+ Add Document" to upload.</p>`;
      return;
    }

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
        html += `<button onclick="window._activeStepReplaceDoc('${doc.id}','${esc(doc.document_name || '')}','${esc(doc.remarks || '')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
        html += `<button onclick="window._activeStepDeleteDoc('${doc.id}','${esc(doc.document_name || doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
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
        validationMsg.textContent = `Please upload at least one ${deptName} document before advancing the workflow.`;
      } else {
        validationMsg.classList.add('hidden');
      }
    }

    if (addBtn) {
      if (v.is_locked || !canEdit) {
        addBtn.classList.add('hidden');
      } else {
        addBtn.classList.remove('hidden');
      }
    }
  }

  // --- Checklist Update ---
  function updateChecklist(docCount) {
    if (checkDocIcon && checkDoc) {
      if (docCount >= 1) {
        checkDocIcon.textContent = '●';
        checkDocIcon.className = 'text-success';
        checkDoc.className = 'flex items-center gap-2 text-xs text-success font-medium';
      } else {
        checkDocIcon.textContent = '○';
        checkDocIcon.className = 'text-text-muted';
        checkDoc.className = 'flex items-center gap-2 text-xs text-text-muted';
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
        if (errorEl) { errorEl.textContent = err.message || 'Upload failed'; errorEl.classList.remove('hidden'); }
      } finally {
        if (modalSubmitBtn) { modalSubmitBtn.disabled = false; modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload Document'; }
      }
    });
  }

  // --- Add Button ---
  if (addBtn) addBtn.addEventListener('click', () => openModal(null, '', ''));

  // --- Global Handlers ---
  window._activeStepReplaceDoc = (docId, docName, remarks) => openModal(docId, docName, remarks);
  window._activeStepDeleteDoc = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"?`)) return;
    try {
      const r = await fetch(API_URL, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: docId }) });
      if (!r.ok) { alert((await r.json()).error || 'Delete failed'); return; }
      await loadData();
    } catch { alert('Delete failed.'); }
  };

  // --- Init ---
  loadData();
})();
