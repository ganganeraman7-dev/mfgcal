// Customer Pricing Documents & Quote Information - Upload/Manage UI
(function() {
  const section = document.getElementById('customer-pricing-docs-section');
  if (!section) return;
  const rfqId = section.dataset.rfqId;
  const canEdit = section.dataset.canEdit === 'true';
  const docList = document.getElementById('customer-pricing-doc-list');
  if (!docList) return;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/customer-pricing`;
  const QUOTE_URL = `/workspace/rfqs/${rfqId}/documents/customer-pricing-quote`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const WORKFLOW_URL = `/workspace/rfqs/${rfqId}/workflow`;
  const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
  const MAX_SIZE = 50 * 1024 * 1024;

  let pricingData = null;
  let selectedFile = null;
  let isReplaceMode = false;
  let saveTimeout = null;

  // DOM refs - Collapse
  const toggle = document.getElementById('customer-pricing-toggle');
  const chevron = document.getElementById('customer-pricing-chevron');
  const expanded = document.getElementById('customer-pricing-expanded');
  const collapsedSummary = document.getElementById('customer-pricing-collapsed-summary');
  const headerStats = document.getElementById('customer-pricing-header-stats');
  const headerBadge = document.getElementById('customer-pricing-header-badge');
  const csStatus = document.getElementById('customer-pricing-cs-status');
  const csDocs = document.getElementById('customer-pricing-cs-docs');

  // DOM refs - Quote Form
  const quoteValueInput = document.getElementById('customer-pricing-quote-value');
  const currencySelect = document.getElementById('customer-pricing-currency');
  const validUntilInput = document.getElementById('customer-pricing-valid-until');
  const submissionDateInput = document.getElementById('customer-pricing-submission-date');
  const paymentTermsInput = document.getElementById('customer-pricing-payment-terms');
  const deliveryTermsInput = document.getElementById('customer-pricing-delivery-terms');
  const commercialRemarksInput = document.getElementById('customer-pricing-commercial-remarks');
  const quoteSaveStatus = document.getElementById('customer-pricing-quote-save-status');

  // DOM refs - Documents
  const validationMsg = document.getElementById('customer-pricing-validation-msg');
  const addBtn = document.getElementById('customer-pricing-add-btn');

  // DOM refs - Checklist & Submit
  const checklistSection = document.getElementById('customer-pricing-checklist');
  const checkPdConsolidation = document.getElementById('customer-pricing-check-pd');
  const checkDocument = document.getElementById('customer-pricing-check-doc');
  const checkQuoteValue = document.getElementById('customer-pricing-check-quote');
  const checkSubmissionDate = document.getElementById('customer-pricing-check-date');
  const checkCurrency = document.getElementById('customer-pricing-check-currency');
  const submissionSummary = document.getElementById('customer-pricing-submission-summary');
  const summaryContent = document.getElementById('customer-pricing-summary-content');
  const submitBtn = document.getElementById('customer-pricing-submit-btn');

  // DOM refs - Modal
  const modal = document.getElementById('customer-pricing-upload-modal');
  const modalTitle = document.getElementById('customer-pricing-modal-title');
  const form = document.getElementById('customer-pricing-upload-form');
  const docIdInput = document.getElementById('customer-pricing-doc-id');
  const docNameInput = document.getElementById('customer-pricing-doc-name');
  const fileInput = document.getElementById('customer-pricing-file-input');
  const dropZone = document.getElementById('customer-pricing-drop-zone');
  const fileSelected = document.getElementById('customer-pricing-file-selected');
  const remarksInput = document.getElementById('customer-pricing-remarks');
  const modalSubmitBtn = document.getElementById('customer-pricing-submit-upload-btn');
  const cancelBtn = document.getElementById('customer-pricing-cancel-btn');
  const closeBtn = document.getElementById('customer-pricing-modal-close');
  const errorEl = document.getElementById('customer-pricing-upload-error');


  // --- Collapse/Expand ---
  let isExpanded = sessionStorage.getItem('customer_pricing_expanded') !== 'false';

  function setExpanded(val) {
    isExpanded = val;
    sessionStorage.setItem('customer_pricing_expanded', val ? 'true' : 'false');
    if (chevron) chevron.style.transform = val ? 'rotate(90deg)' : '';
    if (expanded) expanded.classList.toggle('hidden', !val);
    if (collapsedSummary) collapsedSummary.classList.toggle('hidden', val);
  }

  if (toggle) toggle.addEventListener('click', () => setExpanded(!isExpanded));


  // --- Load Data ---
  async function loadPricingData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      pricingData = await res.json();
      renderAll();
    } catch (e) {
      docList.innerHTML = '<p class="text-xs text-danger p-4">Failed to load Customer Pricing data.</p>';
    }
  }

  function renderAll() {
    populateQuoteForm();
    renderDocuments();
    renderHeader();
    renderChecklist();
    renderSubmissionSummary();
    renderValidation();
  }


  // --- Populate Quote Form ---
  function populateQuoteForm() {
    if (!pricingData || !pricingData.quote_info) return;
    const q = pricingData.quote_info;
    if (quoteValueInput && q.estimated_value) quoteValueInput.value = q.estimated_value;
    if (currencySelect && q.currency_code) currencySelect.value = q.currency_code;
    if (validUntilInput && q.quote_valid_until) validUntilInput.value = q.quote_valid_until;
    if (submissionDateInput && q.customer_submission_date) submissionDateInput.value = q.customer_submission_date;
    if (paymentTermsInput && q.payment_terms) paymentTermsInput.value = q.payment_terms;
    if (deliveryTermsInput && q.delivery_terms) deliveryTermsInput.value = q.delivery_terms;
    if (commercialRemarksInput && q.commercial_remarks) commercialRemarksInput.value = q.commercial_remarks;
  }


  // --- Auto-Save Quote ---
  function scheduleQuoteSave() {
    if (!canEdit) return;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(saveQuoteInfo, 800);
  }

  async function saveQuoteInfo() {
    if (!canEdit) return;
    if (quoteSaveStatus) { quoteSaveStatus.textContent = 'Saving...'; quoteSaveStatus.className = 'text-[10px] text-text-muted ml-2'; }
    try {
      const payload = {
        estimated_value: quoteValueInput ? quoteValueInput.value : null,
        currency_code: currencySelect ? currencySelect.value : null,
        quote_valid_until: validUntilInput ? validUntilInput.value : null,
        customer_submission_date: submissionDateInput ? submissionDateInput.value : null,
        payment_terms: paymentTermsInput ? paymentTermsInput.value : null,
        delivery_terms: deliveryTermsInput ? deliveryTermsInput.value : null,
        commercial_remarks: commercialRemarksInput ? commercialRemarksInput.value : null,
      };
      const res = await fetch(QUOTE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Save failed');
      const data = await res.json();
      if (data.quote_info && pricingData) {
        pricingData.quote_info = data.quote_info;
        // Update validation
        pricingData.validation.has_quote_value = !!data.quote_info.estimated_value && data.quote_info.estimated_value > 0;
        pricingData.validation.has_submission_date = !!data.quote_info.customer_submission_date;
        pricingData.validation.has_currency = !!data.quote_info.currency_code;
        pricingData.validation.is_satisfied = pricingData.validation.document_count >= 1 && pricingData.validation.has_quote_value && pricingData.validation.has_submission_date && pricingData.validation.has_currency;
      }
      if (quoteSaveStatus) { quoteSaveStatus.textContent = '✓ Saved'; quoteSaveStatus.className = 'text-[10px] text-success ml-2'; }
      renderChecklist();
      renderSubmissionSummary();
      renderValidation();
    } catch (e) {
      if (quoteSaveStatus) { quoteSaveStatus.textContent = '✗ Error'; quoteSaveStatus.className = 'text-[10px] text-danger ml-2'; }
    }
  }

  // Attach auto-save listeners
  const quoteFields = [quoteValueInput, currencySelect, validUntilInput, submissionDateInput, paymentTermsInput, deliveryTermsInput, commercialRemarksInput];
  quoteFields.forEach(el => {
    if (!el) return;
    el.addEventListener('change', scheduleQuoteSave);
    if (el.tagName === 'INPUT' && el.type !== 'date') {
      el.addEventListener('blur', scheduleQuoteSave);
    }
  });


  // --- Render Header ---
  function renderHeader() {
    if (!pricingData) return;
    const v = pricingData.validation;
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
        headerBadge.textContent = '⚠ Incomplete';
      }
      headerBadge.classList.remove('hidden');
    }

    if (csStatus) {
      if (v.is_locked) {
        csStatus.innerHTML = '<span class="text-gray-400 font-medium">🔒 Submitted to Management Review — Documents Locked</span>';
      } else if (v.is_satisfied) {
        csStatus.innerHTML = '<span class="text-success font-medium">✓ Ready to Submit to Management Review</span>';
      } else {
        csStatus.innerHTML = '<span class="text-warning font-medium">⚠ Complete Quote Information & Upload Documents</span>';
      }
    }
    if (csDocs) csDocs.textContent = `${v.document_count} Uploaded`;
  }


  // --- Render Documents ---
  function renderDocuments() {
    if (!pricingData) return;
    const docs = pricingData.documents;
    const v = pricingData.validation;

    if (docs.length === 0) {
      docList.innerHTML = '<p class="px-4 py-6 text-xs text-text-muted italic text-center">No Customer Pricing documents uploaded yet.</p>';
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
        html += `<button onclick="window._customerPricingReplaceDoc('${doc.id}','${esc(doc.document_name||'')}','${esc(doc.remarks||'')}')" class="px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10 rounded">Replace</button>`;
        html += `<button onclick="window._customerPricingDeleteDoc('${doc.id}','${esc(doc.document_name||doc.original_name)}')" class="px-1.5 py-0.5 text-[10px] text-danger hover:bg-danger/10 rounded">Delete</button>`;
      }
      html += `</div></div>`;
    }
    html += '</div>';
    docList.innerHTML = html;
  }


  // --- Render Checklist ---
  function renderChecklist() {
    if (!pricingData || !checklistSection) return;
    const v = pricingData.validation;

    // PD Consolidation is always complete if we're at costing stage
    const pdDone = true;

    function setCheck(el, passed) {
      if (!el) return;
      el.innerHTML = passed
        ? '<span class="text-success mr-2">✓</span>' + el.dataset.label
        : '<span class="text-text-muted mr-2">○</span>' + el.dataset.label;
      el.className = passed ? 'text-xs text-text-primary' : 'text-xs text-text-muted';
    }

    setCheck(checkPdConsolidation, pdDone);
    setCheck(checkDocument, v.document_count >= 1);
    setCheck(checkQuoteValue, v.has_quote_value);
    setCheck(checkSubmissionDate, v.has_submission_date);
    setCheck(checkCurrency, v.has_currency);

    checklistSection.classList.remove('hidden');
  }


  // --- Render Submission Summary ---
  function renderSubmissionSummary() {
    if (!pricingData || !submissionSummary || !summaryContent) return;
    const v = pricingData.validation;
    const q = pricingData.quote_info;

    if (v.is_satisfied) {
      submissionSummary.classList.remove('hidden');
      let html = '<div class="space-y-1">';
      html += `<p class="text-xs"><span class="text-text-muted">Quote Value:</span> <span class="font-medium">${q.currency_code || ''} ${formatNumber(q.estimated_value)}</span></p>`;
      if (q.quote_valid_until) html += `<p class="text-xs"><span class="text-text-muted">Valid Until:</span> <span class="font-medium">${q.quote_valid_until}</span></p>`;
      if (q.customer_submission_date) html += `<p class="text-xs"><span class="text-text-muted">Submission Date:</span> <span class="font-medium">${q.customer_submission_date}</span></p>`;
      if (q.payment_terms) html += `<p class="text-xs"><span class="text-text-muted">Payment Terms:</span> <span class="font-medium">${esc(q.payment_terms)}</span></p>`;
      if (q.delivery_terms) html += `<p class="text-xs"><span class="text-text-muted">Delivery Terms:</span> <span class="font-medium">${esc(q.delivery_terms)}</span></p>`;
      html += `<p class="text-xs"><span class="text-text-muted">Documents:</span> <span class="font-medium">${v.document_count}</span></p>`;
      html += '</div>';
      summaryContent.innerHTML = html;
    } else {
      submissionSummary.classList.add('hidden');
    }
  }


  // --- Render Validation ---
  function renderValidation() {
    if (!pricingData) return;
    const v = pricingData.validation;

    if (validationMsg) {
      if (v.is_locked) {
        validationMsg.classList.add('hidden');
      } else if (!v.is_satisfied) {
        validationMsg.classList.remove('hidden');
        validationMsg.textContent = 'Please upload at least one Customer Pricing document before submitting this RFQ for Management Review.';
      } else {
        validationMsg.classList.add('hidden');
      }
    }

    if (submitBtn) {
      if (v.is_locked) {
        submitBtn.disabled = true;
        submitBtn.title = 'Already submitted to Management Review';
        submitBtn.textContent = '✓ Submitted to Management Review';
      } else if (!v.is_satisfied) {
        submitBtn.disabled = true;
        submitBtn.title = 'Complete all required fields and upload at least one document';
      } else {
        submitBtn.disabled = false;
        submitBtn.title = '';
      }
    }

    if (addBtn) {
      if (v.is_locked || !canEdit) {
        addBtn.classList.add('hidden');
      } else {
        addBtn.classList.remove('hidden');
      }
    }

    // Disable form fields if locked
    if (v.is_locked) {
      quoteFields.forEach(el => { if (el) el.disabled = true; });
    }
  }


  // --- Modal Logic ---
  function openModal(replaceDocId, existingName, existingRemarks) {
    isReplaceMode = !!replaceDocId;
    if (docIdInput) docIdInput.value = replaceDocId || '';
    if (docNameInput) { docNameInput.value = existingName || ''; docNameInput.placeholder = 'e.g. Customer Quotation, Price Breakdown, Commercial Proposal'; }
    if (remarksInput) remarksInput.value = existingRemarks || '';
    selectedFile = null;
    if (fileInput) fileInput.value = '';
    if (fileSelected) fileSelected.classList.add('hidden');
    if (errorEl) errorEl.classList.add('hidden');
    if (modalTitle) modalTitle.textContent = isReplaceMode ? 'Replace Document' : 'Upload Document';
    if (modalSubmitBtn) modalSubmitBtn.textContent = isReplaceMode ? 'Replace' : 'Upload';
    updateModalSubmitState();
    if (modal) modal.classList.remove('hidden');
    if (docNameInput) docNameInput.focus();
  }

  function closeModal() {
    if (modal) modal.classList.add('hidden');
    selectedFile = null;
    isReplaceMode = false;
  }

  function updateModalSubmitState() {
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
  if (docNameInput) docNameInput.addEventListener('input', updateModalSubmitState);

  function selectFile(file) {
    const ext = file.name.split('.').pop()?.toLowerCase()||'';
    if (!ALLOWED_EXT.has(ext)) { if(errorEl){ errorEl.textContent=`File type .${ext} not allowed.`; errorEl.classList.remove('hidden'); } return; }
    if (file.size > MAX_SIZE) { if(errorEl){ errorEl.textContent='File too large (max 50 MB).'; errorEl.classList.remove('hidden'); } return; }
    selectedFile = file;
    if (fileSelected) { fileSelected.textContent = `✓ ${file.name} (${fmtSize(file.size)})`; fileSelected.classList.remove('hidden'); }
    if (errorEl) errorEl.classList.add('hidden');
    updateModalSubmitState();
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
        await loadPricingData();
      } catch(err) {
        if (errorEl) { errorEl.textContent=err.message||'Failed'; errorEl.classList.remove('hidden'); }
      } finally {
        if (modalSubmitBtn) { modalSubmitBtn.disabled=false; modalSubmitBtn.textContent=isReplaceMode?'Replace':'Upload'; }
      }
    });
  }


  // --- Submit to Management Review ---
  if (submitBtn) {
    submitBtn.addEventListener('click', async () => {
      if (!pricingData || !pricingData.validation.is_satisfied) return;
      if (!confirm('Submit this RFQ to Management Review?\n\nThis will lock all Customer Pricing documents and advance the workflow. This action cannot be undone.')) return;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';

      try {
        const res = await fetch(WORKFLOW_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'advance_mgmt' }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Submission failed');
        }
        submitBtn.textContent = '✓ Submitted to Management Review';
        // Reload page after short delay
        setTimeout(() => window.location.reload(), 1000);
      } catch (e) {
        alert(e.message || 'Failed to submit to Management Review.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit to Management Review';
      }
    });
  }


  // Global handlers
  window._customerPricingAddDoc = () => openModal(null, '', '');
  window._customerPricingReplaceDoc = (docId, docName, remarks) => openModal(docId, docName, remarks);
  window._customerPricingDeleteDoc = async (docId, docName) => {
    if (!confirm(`Delete "${docName}"?`)) return;
    try {
      const r = await fetch(API_URL, {method:'DELETE', headers:{'Content-Type':'application/json'}, body:JSON.stringify({document_id:docId})});
      if (!r.ok) { alert((await r.json()).error||'Delete failed'); return; }
      await loadPricingData();
    } catch { alert('Delete failed.'); }
  };

  // Utilities
  function fmtSize(b) { return b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB'; }
  function fmtDate(dt) { if(!dt) return ''; const d=new Date(dt.includes('Z')?dt:dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})+' '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}); }
  function esc(s) { const d=document.createElement('div'); d.textContent=s||''; return d.innerHTML; }
  function formatNumber(n) { if (!n) return '0'; return Number(n).toLocaleString('en-IN'); }

  // Init
  setExpanded(isExpanded);
  loadPricingData();
})();
