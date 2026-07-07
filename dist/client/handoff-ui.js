// Department Document Handoff - Enhanced Collapsible UI
(function() {
  const section = document.getElementById('dept-handoff-section');
  if (!section) return;
  const rfqId = section.dataset.rfqId;
  const deptList = document.getElementById('handoff-dept-list');
  if (!deptList) return;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/department-handoff`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let handoffData = null;
  let selectedFile = null;
  let isReplaceMode = false;
  let expandedDept = null;

  // DOM refs
  const toggle = document.getElementById('handoff-toggle');
  const chevron = document.getElementById('handoff-chevron');
  const expanded = document.getElementById('handoff-expanded');
  const collapsedSummary = document.getElementById('handoff-collapsed-summary');
  const headerStats = document.getElementById('handoff-header-stats');
  const headerBadge = document.getElementById('handoff-header-badge');
  const csStatus = document.getElementById('handoff-cs-status');
  const csProgress = document.getElementById('handoff-cs-progress');
  const csDocs = document.getElementById('handoff-cs-docs');
  const summarySection = document.getElementById('handoff-summary');
  const summaryList = document.getElementById('handoff-summary-list');
  const summaryToggle = document.getElementById('handoff-summary-toggle');
  const summaryChevron = document.getElementById('handoff-summary-chevron');
  const stickyFooter = document.getElementById('handoff-sticky-footer');
  const footerDepts = document.getElementById('handoff-footer-depts');
  const footerDocs = document.getElementById('handoff-footer-docs');
  const footerStatus = document.getElementById('handoff-footer-status');
  const modal = document.getElementById('handoff-upload-modal');
  const modalTitle = document.getElementById('handoff-modal-title');
  const form = document.getElementById('handoff-upload-form');
  const deptIdInput = document.getElementById('handoff-dept-id');
  const docIdInput = document.getElementById('handoff-doc-id');
  const docNameInput = document.getElementById('handoff-doc-name');
  const fileInput = document.getElementById('handoff-file-input');
  const dropZone = document.getElementById('handoff-drop-zone');
  const fileSelected = document.getElementById('handoff-file-selected');
  const remarksInput = document.getElementById('handoff-remarks');
  const submitBtn = document.getElementById('handoff-submit-btn');
  const cancelBtn = document.getElementById('handoff-cancel-btn');
  const closeBtn = document.getElementById('handoff-modal-close');
  const errorEl = document.getElementById('handoff-upload-error');

  // --- Collapse/Expand ---
  let isExpanded = sessionStorage.getItem('handoff_expanded') !== 'false';

  function setExpanded(val) {
    isExpanded = val;
    sessionStorage.setItem('handoff_expanded', val ? 'true' : 'false');
    chevron.style.transform = val ? 'rotate(90deg)' : '';
    expanded.classList.toggle('hidden', !val);
    collapsedSummary.classList.toggle('hidden', val);
    if (stickyFooter) stickyFooter.classList.toggle('hidden', !val);
  }

  toggle.addEventListener('click', () => setExpanded(!isExpanded));

  // Summary toggle
  let summaryOpen = false;
  if (summaryToggle) {
    summaryToggle.addEventListener('click', () => {
      summaryOpen = !summaryOpen;
      summaryList.classList.toggle('hidden', !summaryOpen);
      summaryChevron.style.transform = summaryOpen ? 'rotate(90deg)' : '';
    });
  }

  // --- Load Data ---
  async function loadHandoffData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      handoffData = await res.json();
      renderAll();
    } catch (e) {
      deptList.innerHTML = '<p class="text-xs text-danger p-4">Failed to load department documents.</p>';
    }
  }

  function renderAll() {
    renderDepartments();
    renderHeader();
    renderSummary();
    renderFooter();
  }

  // --- Render Header/Collapsed Summary ---
  function renderHeader() {
    if (!handoffData) return;
    const v = handoffData.validation;
    headerStats.textContent = `${v.departments_with_docs}/${v.departments_total} Depts · ${v.total_documents} Docs`;

    if (v.all_satisfied) {
      headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/15 text-success';
      headerBadge.textContent = '✓ Ready';
      csStatus.innerHTML = '<span class="text-success font-medium">✓ Ready for Parallel Review</span>';
    } else {
      headerBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/15 text-warning';
      headerBadge.textContent = `${v.departments_with_docs}/${v.departments_total}`;
      csStatus.innerHTML = '<span class="text-warning font-medium">⚠ Documents Missing</span>';
    }
    headerBadge.classList.remove('hidden');
    csProgress.textContent = `${v.departments_with_docs} / ${v.departments_total} Departments`;
    csDocs.textContent = `${v.total_documents} Uploaded`;
  }

  // --- Render Departments as Accordions ---
  function renderDepartments() {
    if (!handoffData || !handoffData.departments || handoffData.departments.length === 0) {
      deptList.innerHTML = '<p class="text-xs text-text-muted p-4">No departments assigned.</p>';
      return;
    }

    let html = '';
    for (const dept of handoffData.departments) {
      const s = dept.is_satisfied;
      const count = dept.document_count;
      const isOpen = expandedDept === dept.department_id;
      const badge = s ? 'bg-success/15 text-success' : count === 0 ? 'bg-danger/15 text-danger' : 'bg-warning/15 text-warning';
      const dot = s ? '🟢' : count === 0 ? '🔴' : '🟡';

      html += `<div class="dept-accordion" data-dept-id="${dept.department_id}">`;
      // Accordion header
      html += `<button type="button" class="dept-acc-toggle w-full px-4 py-2.5 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors" data-dept-id="${dept.department_id}">`;
      html += `<div class="flex items-center gap-2">`;
      html += `<span class="text-xs">${dot}</span>`;
      html += `<span class="text-xs font-semibold text-text-primary">${esc(dept.department_name)}</span>`;
      html += `<span class="text-[10px] px-1.5 py-0.5 rounded ${badge} font-medium">${count} doc${count !== 1 ? 's' : ''}</span>`;
      html += `</div>`;
      html += `<div class="flex items-center gap-2">`;
      html += `<button type="button" onclick="event.stopPropagation();window._handoffAddDoc('${dept.department_id}','${esc(dept.department_name)}')" class="px-2 py-0.5 bg-primary/10 hover:bg-primary/20 text-primary rounded text-[10px] font-medium transition-colors">+ Add</button>`;
      html += `<svg class="w-3 h-3 text-text-muted transition-transform ${isOpen ? 'rotate-90' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>`;
      html += `</div></button>`;

      // Accordion content
      html += `<div class="dept-acc-content ${isOpen ? '' : 'hidden'} bg-surface-elevated/20">`;
      if (dept.documents.length === 0) {
        html += `<p class="px-4 py-3 text-[11px] text-text-muted italic">No documents uploaded yet.</p>`;
      } else {
        html += '<div class="divide-y divide-border/20">';
        for (const doc of dept.documents) {
          html += `<div class="px-4 py-2 flex items-center justify-between group">`;
          html += `<div class="min-w-0 mr-2 flex-1">`;
          html += `<p class="text-xs font-medium truncate">${esc(doc.document_name || doc.original_name)}</p>`;
          html += `<p class="text-[10px] text-text-muted">${esc(doc.original_name)} · ${fmtSize(doc.file_size)} · ${esc(doc.uploader_name||'')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · '+esc(doc.remarks) : ''}</p>`;
          html += `</div>`;
          html += `<div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">`;
          html += `<a href="${DOC_URL}/${doc.id}" target="_blank" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Preview</a>`;
          html += `<a href="${DOC_URL}/${doc.id}?download=1" class="px-1.5 py-0.5 text-[10px] text-primary hover:bg-primary/10 rounded">Download</a>`;
          html += `<button onclick="window._handoffReplaceDoc('${doc.id}','${esc(doc.document_name||'')}','${esc(doc.remarks||'')}','${dept.department_id}','${esc(dept.department_name)}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
          html += `<button onclick="window._handoffDeleteDoc('${doc.id}','${esc(doc.document_name||doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
          html += `</div></div>`;
        }
        html += '</div>';
      }
      html += `</div></div>`;
    }
    deptList.innerHTML = html;

    // Bind accordion toggles
    deptList.querySelectorAll('.dept-acc-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deptId;
        expandedDept = expandedDept === id ? null : id;
        renderDepartments();
      });
    });
  }

  // --- Render Summary ---
  function renderSummary() {
    if (!handoffData || handoffData.validation.total_documents === 0) {
      summarySection.classList.add('hidden');
      return;
    }
    summarySection.classList.remove('hidden');
    let html = '';
    for (const dept of handoffData.departments) {
      const icon = dept.is_satisfied ? '✓' : '✗';
      const cls = dept.is_satisfied ? 'text-success' : 'text-danger';
      html += `<div class="flex items-center justify-between text-xs py-0.5"><span class="${cls}">${icon} ${esc(dept.department_name)}</span><span class="font-medium ${cls}">${dept.document_count}</span></div>`;
    }
    summaryList.innerHTML = html;
  }

  // --- Render Footer ---
  function renderFooter() {
    if (!stickyFooter || !handoffData) return;
    const v = handoffData.validation;
    stickyFooter.classList.remove('hidden');
    footerDepts.textContent = `${v.departments_with_docs}/${v.departments_total} Depts Ready`;
    footerDocs.textContent = `${v.total_documents} Docs`;
    footerStatus.textContent = v.all_satisfied ? '✓ Ready' : '⚠ Incomplete';
    footerStatus.className = `font-medium ${v.all_satisfied ? 'text-success' : 'text-warning'}`;
  }

  // --- Modal Logic ---
  function openModal(deptId, deptName, replaceDocId, existingName, existingRemarks) {
    isReplaceMode = !!replaceDocId;
    deptIdInput.value = deptId;
    docIdInput.value = replaceDocId || '';
    docNameInput.value = existingName || '';
    remarksInput.value = existingRemarks || '';
    selectedFile = null;
    fileInput.value = '';
    fileSelected.classList.add('hidden');
    errorEl.classList.add('hidden');
    modalTitle.textContent = isReplaceMode ? `Replace — ${deptName}` : `Upload — ${deptName}`;
    submitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload';
    updateSubmitState();
    modal.classList.remove('hidden');
    docNameInput.focus();
  }

  function closeModal() { modal.classList.add('hidden'); selectedFile = null; isReplaceMode = false; }

  function updateSubmitState() {
    const hasName = docNameInput.value.trim().length > 0;
    submitBtn.disabled = !(hasName && (isReplaceMode || !!selectedFile));
  }

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-primary','bg-primary/5'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-primary','bg-primary/5'));
  dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('border-primary','bg-primary/5'); if(e.dataTransfer?.files?.[0]) selectFile(e.dataTransfer.files[0]); });
  fileInput.addEventListener('change', () => { if(fileInput.files?.[0]) selectFile(fileInput.files[0]); });
  docNameInput.addEventListener('input', updateSubmitState);

  function selectFile(file) {
    const ext = file.name.split('.').pop()?.toLowerCase()||'';
    if (!ALLOWED_EXT.has(ext)) { errorEl.textContent=`File type .${ext} not allowed.`; errorEl.classList.remove('hidden'); return; }
    if (file.size > MAX_SIZE) { errorEl.textContent='File too large (max 50 MB).'; errorEl.classList.remove('hidden'); return; }
    selectedFile = file;
    fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`;
    fileSelected.classList.remove('hidden');
    errorEl.classList.add('hidden');
    updateSubmitState();
  }

  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if(e.target===modal) closeModal(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    errorEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading...';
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
        fd.append('department_id', deptIdInput.value);
        const r = await fetch(API_URL, {method:'POST', body:fd});
        if (!r.ok) throw new Error((await r.json()).error||'Upload failed');
      }
      closeModal();
      await loadHandoffData();
    } catch(err) { errorEl.textContent=err.message||'Failed'; errorEl.classList.remove('hidden'); }
    finally { submitBtn.disabled=false; submitBtn.textContent=isReplaceMode?'Replace':'Upload'; }
  });

  // Global handlers
  window._handoffAddDoc = (id, name) => openModal(id, name, null, '', '');
  window._handoffReplaceDoc = (docId, docName, remarks, deptId, deptName) => openModal(deptId, deptName, docId, docName, remarks);
  window._handoffDeleteDoc = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"?`)) return;
    try {
      const r = await fetch(API_URL, {method:'DELETE', headers:{'Content-Type':'application/json'}, body:JSON.stringify({document_id:docId})});
      if (!r.ok) { alert((await r.json()).error||'Delete failed'); return; }
      await loadHandoffData();
    } catch { alert('Delete failed.'); }
  };

  // Utilities
  function fmtSize(b) { return b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB'; }
  function fmtDate(dt) { if(!dt) return ''; const d=new Date(dt.includes('Z')?dt:dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}); }
  function esc(s) { const d=document.createElement('div'); d.textContent=s||''; return d.innerHTML; }

  // Init
  setExpanded(isExpanded);
  loadHandoffData();
})();
