// Department Document Handoff - Enterprise PDM-style UI
(function() {
  const section = document.getElementById('dept-handoff-section');
  if (!section) return;
  const rfqId = section.dataset.rfqId;
  const deptList = document.getElementById('handoff-dept-list');
  if (!deptList) return;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/department-handoff/`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let handoffData = null;
  let selectedFile = null;
  let isReplaceMode = false;
  let expandedDepts = new Set();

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
      window.dispatchEvent(new CustomEvent('handoff-updated'));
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

  // --- Render Header ---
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

  // --- Render Departments ---
  function renderDepartments() {
    if (!handoffData || !handoffData.departments || handoffData.departments.length === 0) {
      deptList.innerHTML = '<div class="px-4 py-6 text-center"><p class="text-xs text-text-muted">No departments assigned for this RFQ.</p></div>';
      return;
    }

    let html = '<div class="divide-y divide-border/40">';
    for (const dept of handoffData.departments) {
      const s = dept.is_satisfied;
      const count = dept.document_count;
      const isOpen = expandedDepts.has(dept.department_id);
      const statusIcon = s ? '🟢' : count > 0 ? '🟡' : '🔴';
      const statusText = s ? 'Ready' : count > 0 ? 'In Progress' : 'No Documents';
      const statusColor = s ? 'text-success' : count > 0 ? 'text-warning' : 'text-danger';

      html += `<div class="dept-block" data-dept-id="${dept.department_id}">`;

      // Department Header Row - single line with all info
      html += `<div class="dept-header flex items-center px-4 py-2.5 cursor-pointer hover:bg-surface-elevated/40 transition-colors" data-dept-id="${dept.department_id}">`;
      // Chevron
      html += `<svg class="w-3 h-3 text-text-muted shrink-0 mr-2 transition-transform ${isOpen ? 'rotate-90' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>`;
      // Department name
      html += `<span class="text-xs font-semibold text-text-primary mr-3">${esc(dept.department_name)}</span>`;
      // Status badge
      html += `<span class="text-[10px] ${statusColor} font-medium mr-3">${statusIcon} ${statusText}</span>`;
      // Spacer
      html += `<span class="flex-1"></span>`;
      // Doc count
      html += `<span class="text-[10px] text-text-muted mr-3">${count} Document${count !== 1 ? 's' : ''}</span>`;
      // Add button
      html += `<button type="button" onclick="event.stopPropagation();window._handoffAddDoc('${dept.department_id}','${esc(dept.department_name)}')" class="px-2.5 py-1 border border-border hover:border-primary/50 hover:bg-primary/5 text-primary rounded text-[10px] font-medium transition-colors">+ Add Document</button>`;
      html += `</div>`;

      // Department Content (collapsible)
      html += `<div class="dept-content ${isOpen ? '' : 'hidden'}">`;
      if (count === 0) {
        html += `<div class="px-4 py-4 bg-surface-elevated/20 text-center">`;
        html += `<p class="text-[11px] text-text-muted mb-2">No documents uploaded yet.</p>`;
        html += `<button type="button" onclick="window._handoffAddDoc('${dept.department_id}','${esc(dept.department_name)}')" class="px-3 py-1.5 border border-dashed border-primary/40 hover:border-primary hover:bg-primary/5 text-primary rounded-lg text-[11px] font-medium transition-colors">📤 Add Document</button>`;
        html += `</div>`;
      } else {
        html += '<div class="divide-y divide-border/20 bg-surface-elevated/10">';
        for (const doc of dept.documents) {
          html += `<div class="px-4 py-2 flex items-center justify-between group hover:bg-surface-elevated/30 transition-colors">`;
          html += `<div class="flex items-center gap-2.5 min-w-0 flex-1 mr-2">`;
          html += `<svg class="w-3.5 h-3.5 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>`;
          html += `<div class="min-w-0">`;
          html += `<p class="text-[11px] font-medium text-text-primary truncate">${esc(doc.document_name || doc.original_name)}</p>`;
          html += `<p class="text-[10px] text-text-muted truncate">Uploaded by ${esc(doc.uploader_name||'—')} · ${fmtDate(doc.created_at)}${doc.remarks ? ' · '+esc(doc.remarks) : ''}</p>`;
          html += `</div></div>`;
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
    html += '</div>';
    deptList.innerHTML = html;

    // Bind header toggles
    deptList.querySelectorAll('.dept-header').forEach(hdr => {
      hdr.addEventListener('click', () => {
        const id = hdr.dataset.deptId;
        if (expandedDepts.has(id)) { expandedDepts.delete(id); } else { expandedDepts.add(id); }
        renderDepartments();
      });
    });
  }

  // --- Render Summary ---
  function renderSummary() {
    if (!handoffData || !handoffData.departments || handoffData.departments.length === 0) {
      summarySection.classList.add('hidden');
      return;
    }
    summarySection.classList.remove('hidden');
    let html = '';
    for (const dept of handoffData.departments) {
      const icon = dept.is_satisfied ? '✓' : '○';
      const cls = dept.is_satisfied ? 'text-success' : 'text-text-muted';
      html += `<div class="flex items-center justify-between text-[11px] py-0.5"><span class="${cls} font-medium">${icon} ${esc(dept.department_name)}</span><span class="${cls}">${dept.document_count} doc${dept.document_count !== 1 ? 's' : ''}</span></div>`;
    }
    summaryList.innerHTML = html;
  }

  // --- Render Footer ---
  function renderFooter() {
    if (!stickyFooter || !handoffData) return;
    const v = handoffData.validation;
    stickyFooter.classList.remove('hidden');
    const waiting = handoffData.departments.filter(d => !d.is_satisfied).map(d => d.department_name);
    footerDepts.textContent = `${v.departments_with_docs}/${v.departments_total} Depts Ready`;
    footerDocs.textContent = `${v.total_documents} Docs`;
    if (v.all_satisfied) {
      footerStatus.textContent = '✓ All Ready';
      footerStatus.className = 'font-medium text-success text-[11px]';
    } else {
      footerStatus.textContent = `⚠ Waiting: ${waiting.join(', ')}`;
      footerStatus.className = 'font-medium text-warning text-[11px] truncate max-w-[200px]';
      footerStatus.title = `Waiting: ${waiting.join(', ')}`;
    }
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
      // Auto-expand the department we just uploaded to
      expandedDepts.add(deptIdInput.value);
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
  function fmtDate(dt) { if(!dt) return ''; const d=new Date(dt.includes('Z')?dt:dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})+' '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}); }
  function esc(s) { const d=document.createElement('div'); d.textContent=s||''; return d.innerHTML; }

  // Init
  setExpanded(isExpanded);
  loadHandoffData();
})();
