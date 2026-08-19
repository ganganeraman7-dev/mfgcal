/**
 * TPI-4: Timeplan Import UI
 *
 * Client-side logic for the Import Timeplan workflow.
 * Handles: file selection, upload, progress, success/error display, mapping UI, profiles.
 *
 * Requires: projectId variable defined via define:vars in parent page.
 */
(function initTimeplanImport() {
  'use strict';

  // Exit early if import section doesn't exist (permission-gated)
  const importSection = document.getElementById('timeplan-import-section');
  if (!importSection) return;

  // ═══════════════════════════════════════════════════════════════════════════
  // DOM REFERENCES
  // ═══════════════════════════════════════════════════════════════════════════

  const btnImport = document.getElementById('btn-import-timeplan');
  const modal = document.getElementById('timeplan-import-modal');
  const modalBackdrop = document.getElementById('import-modal-backdrop');
  const modalClose = document.getElementById('import-modal-close');

  // Steps
  const stepUpload = document.getElementById('import-step-upload');
  const stepProgress = document.getElementById('import-step-progress');
  const stepSuccess = document.getElementById('import-step-success');
  const stepMapping = document.getElementById('import-step-mapping');
  const stepError = document.getElementById('import-step-error');

  // Upload step
  const dropZone = document.getElementById('import-drop-zone');
  const fileInput = document.getElementById('import-file-input');
  const fileSelected = document.getElementById('import-file-selected');
  const fileNameEl = document.getElementById('import-file-name');
  const fileSizeEl = document.getElementById('import-file-size');
  const fileRemoveBtn = document.getElementById('import-file-remove');
  const profileSelect = document.getElementById('import-profile-select');

  // Progress step
  const progressUploading = document.getElementById('progress-uploading');
  const progressDetecting = document.getElementById('progress-detecting');
  const progressParsing = document.getElementById('progress-parsing');
  const progressBuilding = document.getElementById('progress-building');
  const progressBar = document.getElementById('import-progress-bar');

  // Success step
  const formatNameEl = document.getElementById('import-format-name');
  const statTasks = document.getElementById('import-stat-tasks');
  const statMilestones = document.getElementById('import-stat-milestones');
  const statDeps = document.getElementById('import-stat-deps');
  const statusBadge = document.getElementById('import-status-badge');

  // Mapping step
  const mappingTableBody = document.getElementById('mapping-table-body');
  const mappingSaveProfile = document.getElementById('mapping-save-profile');
  const mappingProfileNameRow = document.getElementById('mapping-profile-name-row');
  const mappingProfileName = document.getElementById('mapping-profile-name');

  // Error step
  const errorMessage = document.getElementById('import-error-message');

  // Footer buttons
  const btnCancel = document.getElementById('import-btn-cancel');
  const btnUpload = document.getElementById('import-btn-upload');
  const btnSubmitMapping = document.getElementById('import-btn-submit-mapping');
  const btnContinue = document.getElementById('import-btn-continue');
  const btnRetry = document.getElementById('import-btn-retry');

  // History
  const historyList = document.getElementById('import-history-list');
  const historyCount = document.getElementById('import-history-count');

  // ═══════════════════════════════════════════════════════════════════════════
  // STATE
  // ═══════════════════════════════════════════════════════════════════════════

  let selectedFile = null;
  let currentImportId = null;
  let currentStep = 'upload'; // upload, progress, success, mapping, error
  let detectedColumns = null;
  let currentMappings = {}; // source_column → target_field

  // Canonical target fields for mapping dropdowns
  const TARGET_FIELDS = [
    { value: '', label: '— Skip —' },
    { value: 'name', label: 'Task Name', required: true },
    { value: 'startDate', label: 'Start Date' },
    { value: 'finishDate', label: 'Finish Date' },
    { value: 'durationDays', label: 'Duration' },
    { value: 'percentComplete', label: '% Complete' },
    { value: 'priority', label: 'Priority' },
    { value: 'status', label: 'Status' },
    { value: 'ownerRaw', label: 'Owner' },
    { value: 'departmentRaw', label: 'Department' },
    { value: 'wbs', label: 'WBS' },
    { value: 'outlineLevel', label: 'Outline Level' },
    { value: 'externalTaskId', label: 'Task ID' },
    { value: 'notes', label: 'Notes' },
    { value: 'category', label: 'Category' },
    { value: 'constraintType', label: 'Constraint Type' },
    { value: 'constraintDate', label: 'Constraint Date' },
    { value: 'description', label: 'Description' },
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // MODAL MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════

  function openModal() {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    resetToUpload();
    loadProfiles();
  }

  function closeModal() {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    selectedFile = null;
    currentImportId = null;
  }

  function showStep(step) {
    currentStep = step;
    stepUpload.classList.toggle('hidden', step !== 'upload');
    stepProgress.classList.toggle('hidden', step !== 'progress');
    stepSuccess.classList.toggle('hidden', step !== 'success');
    stepMapping.classList.toggle('hidden', step !== 'mapping');
    stepError.classList.toggle('hidden', step !== 'error');

    // Footer buttons
    btnUpload.classList.toggle('hidden', step !== 'upload');
    btnSubmitMapping.classList.toggle('hidden', step !== 'mapping');
    btnContinue.classList.toggle('hidden', step !== 'success');
    btnRetry.classList.toggle('hidden', step !== 'error');
    btnCancel.textContent = step === 'success' ? 'Close' : 'Cancel';
  }

  function resetToUpload() {
    showStep('upload');
    selectedFile = null;
    fileSelected.classList.add('hidden');
    dropZone.classList.remove('hidden');
    btnUpload.disabled = true;
    btnUpload.classList.remove('hidden');
    resetProgress();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FILE SELECTION
  // ═══════════════════════════════════════════════════════════════════════════

  function handleFileSelect(file) {
    if (!file) return;

    // Validate extension
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    const allowed = ['.xlsx', '.xls', '.xml'];
    if (!allowed.includes(ext)) {
      showToast('Unsupported file type. Please select .xlsx, .xls, or .xml');
      return;
    }

    // Validate size (50 MB)
    if (file.size > 50 * 1024 * 1024) {
      showToast('File too large. Maximum size is 50 MB.');
      return;
    }

    selectedFile = file;
    fileNameEl.textContent = file.name;
    fileSizeEl.textContent = formatFileSize(file.size);
    fileSelected.classList.remove('hidden');
    dropZone.classList.add('hidden');
    btnUpload.disabled = false;
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UPLOAD & ANALYZE
  // ═══════════════════════════════════════════════════════════════════════════

  async function startUpload() {
    if (!selectedFile) return;

    showStep('progress');
    setProgressStage('uploading');

    try {
      const formData = new FormData();
      formData.append('action', 'upload');
      formData.append('file', selectedFile);
      formData.append('project_id', projectId);

      const selectedProfile = profileSelect.value;
      if (selectedProfile) {
        formData.append('profile_id', selectedProfile);
      }

      // Simulate progress stages with timing
      setTimeout(() => setProgressStage('detecting'), 800);
      setTimeout(() => setProgressStage('parsing'), 1600);
      setTimeout(() => setProgressStage('building'), 2400);

      const resp = await fetch('/workspace/api/timeplan-import', {
        method: 'POST',
        body: formData,
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        showError(data.error || 'Upload failed. Please try again.');
        return;
      }

      currentImportId = data.data.id;

      if (data.data.status === 'mapping_required') {
        // Needs user mapping
        detectedColumns = data.data.detected_columns || null;
        await loadMappingUI();
      } else {
        // Success — show results
        showSuccess(data.data);
      }
    } catch (err) {
      console.error('[TPI-4] Upload error:', err);
      showError('Network error. Please check your connection and try again.');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PROGRESS UI
  // ═══════════════════════════════════════════════════════════════════════════

  function resetProgress() {
    const steps = [progressUploading, progressDetecting, progressParsing, progressBuilding];
    steps.forEach((step, i) => {
      step.classList.toggle('opacity-40', i > 0);
      const circle = step.querySelector('div');
      circle.className = i === 0
        ? 'w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin'
        : 'w-4 h-4 rounded-full border-2 border-border';
      step.querySelector('span').className = i === 0
        ? 'text-sm text-text'
        : 'text-sm text-text-muted';
    });
    progressBar.style.width = '10%';
  }

  function setProgressStage(stage) {
    const stages = ['uploading', 'detecting', 'parsing', 'building'];
    const idx = stages.indexOf(stage);
    const els = [progressUploading, progressDetecting, progressParsing, progressBuilding];

    els.forEach((el, i) => {
      const circle = el.querySelector('div');
      const text = el.querySelector('span');
      if (i < idx) {
        // Completed
        el.classList.remove('opacity-40');
        circle.className = 'w-4 h-4 rounded-full bg-success flex items-center justify-center';
        circle.innerHTML = '<svg class="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg>';
        text.className = 'text-sm text-text';
      } else if (i === idx) {
        // Active
        el.classList.remove('opacity-40');
        circle.className = 'w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin';
        circle.innerHTML = '';
        text.className = 'text-sm text-text';
      } else {
        // Pending
        el.classList.add('opacity-40');
        circle.className = 'w-4 h-4 rounded-full border-2 border-border';
        circle.innerHTML = '';
        text.className = 'text-sm text-text-muted';
      }
    });

    progressBar.style.width = `${((idx + 1) / stages.length) * 100}%`;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SUCCESS DISPLAY
  // ═══════════════════════════════════════════════════════════════════════════

  function showSuccess(data) {
    showStep('success');
    formatNameEl.textContent = data.format_display_name || 'Unknown';
    statTasks.textContent = data.tasks_detected || 0;
    statMilestones.textContent = data.milestones_detected || 0;
    statDeps.textContent = data.dependencies_detected || 0;

    // Status badge
    const status = data.status || 'ready';
    if (status === 'ready') {
      statusBadge.textContent = 'Ready for validation';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success';
    } else if (status === 'mapping_required') {
      statusBadge.textContent = 'Mapping required';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning';
    }

    // Refresh history
    loadImportHistory();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ERROR DISPLAY
  // ═══════════════════════════════════════════════════════════════════════════

  function showError(message) {
    showStep('error');
    errorMessage.textContent = message;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MAPPING UI
  // ═══════════════════════════════════════════════════════════════════════════

  async function loadMappingUI() {
    showStep('mapping');

    if (!detectedColumns) {
      // Fetch from API
      try {
        const resp = await fetch(`/workspace/api/timeplan-import?import_id=${currentImportId}&mapping=true`);
        const data = await resp.json();
        if (data.success && data.data.mapping_required) {
          detectedColumns = data.data.columns;
        }
      } catch (err) {
        console.error('[TPI-4] Mapping fetch error:', err);
      }
    }

    if (!detectedColumns) {
      showError('Could not detect columns from the uploaded file.');
      return;
    }

    renderMappingTable(detectedColumns);
  }

  function renderMappingTable(columns) {
    mappingTableBody.innerHTML = '';
    currentMappings = {};

    const sourceColumns = columns.columns || [];
    const autoMap = attemptAutoMap(sourceColumns);

    sourceColumns.forEach((col) => {
      const row = document.createElement('div');
      row.className = 'grid grid-cols-3 gap-0 px-3 py-2 items-center';

      // Source column name
      const sourceCell = document.createElement('div');
      sourceCell.className = 'text-sm text-text truncate pr-2';
      sourceCell.textContent = col;
      sourceCell.title = col;

      // Mapping dropdown
      const selectCell = document.createElement('div');
      const select = document.createElement('select');
      select.className = 'w-full px-2 py-1 text-xs bg-surface-elevated border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary';
      select.dataset.sourceColumn = col;

      TARGET_FIELDS.forEach(tf => {
        const opt = document.createElement('option');
        opt.value = tf.value;
        opt.textContent = tf.label + (tf.required ? ' *' : '');
        select.appendChild(opt);
      });

      // Apply auto-detected mapping
      const mapped = autoMap[col];
      if (mapped) {
        select.value = mapped;
        currentMappings[col] = mapped;
      }

      select.addEventListener('change', () => {
        if (select.value) {
          currentMappings[col] = select.value;
        } else {
          delete currentMappings[col];
        }
        updateMappingStatus();
      });

      selectCell.appendChild(select);

      // Status indicator
      const statusCell = document.createElement('div');
      statusCell.className = 'flex items-center';
      statusCell.dataset.mappingStatus = col;

      if (mapped) {
        statusCell.innerHTML = '<span class="text-xs text-success flex items-center gap-1"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"/></svg>Auto-detected</span>';
      } else {
        const tf = TARGET_FIELDS.find(t => t.value === '');
        statusCell.innerHTML = '<span class="text-xs text-text-muted">Optional</span>';
      }

      row.appendChild(sourceCell);
      row.appendChild(selectCell);
      row.appendChild(statusCell);
      mappingTableBody.appendChild(row);
    });

    updateMappingStatus();
  }

  function updateMappingStatus() {
    const sourceColumns = detectedColumns?.columns || [];
    sourceColumns.forEach((col) => {
      const statusEl = mappingTableBody.querySelector(`[data-mapping-status="${col}"]`);
      if (!statusEl) return;

      const mapped = currentMappings[col];
      if (mapped) {
        const tf = TARGET_FIELDS.find(t => t.value === mapped);
        const isRequired = tf && tf.required;
        statusEl.innerHTML = `<span class="text-xs text-success flex items-center gap-1"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"/></svg>${isRequired ? 'Required' : 'Mapped'}</span>`;
      } else {
        statusEl.innerHTML = '<span class="text-xs text-text-muted">Optional</span>';
      }
    });

    // Check if name is mapped (required)
    const hasMapped = Object.values(currentMappings).includes('name');
    btnSubmitMapping.disabled = !hasMapped;
    if (btnSubmitMapping.disabled) {
      btnSubmitMapping.classList.add('opacity-50', 'cursor-not-allowed');
    } else {
      btnSubmitMapping.classList.remove('opacity-50', 'cursor-not-allowed');
    }
  }

  function attemptAutoMap(columns) {
    const map = {};
    const lower = columns.map(c => c.toLowerCase().trim());

    const patterns = [
      { target: 'name', keywords: ['task name', 'task_name', 'name', 'activity', 'activity name', 'title'] },
      { target: 'startDate', keywords: ['start', 'start date', 'start_date', 'begin', 'planned start'] },
      { target: 'finishDate', keywords: ['finish', 'finish date', 'finish_date', 'end', 'end date', 'due date', 'planned finish'] },
      { target: 'durationDays', keywords: ['duration', 'duration (days)', 'days'] },
      { target: 'percentComplete', keywords: ['% complete', '%complete', 'percent complete', 'progress', 'completion'] },
      { target: 'priority', keywords: ['priority', 'prio'] },
      { target: 'status', keywords: ['status', 'state'] },
      { target: 'ownerRaw', keywords: ['owner', 'resource', 'assigned to', 'assignee', 'resource names', 'responsible'] },
      { target: 'wbs', keywords: ['wbs', 'wbs code', 'outline number'] },
      { target: 'outlineLevel', keywords: ['outline level', 'level', 'indent'] },
      { target: 'notes', keywords: ['notes', 'comments', 'remarks'] },
      { target: 'externalTaskId', keywords: ['id', 'task id', 'uid', 'unique id'] },
      { target: 'departmentRaw', keywords: ['department', 'dept', 'team'] },
    ];

    const usedTargets = new Set();
    patterns.forEach(({ target, keywords }) => {
      if (usedTargets.has(target)) return;
      for (let i = 0; i < lower.length; i++) {
        if (keywords.includes(lower[i]) && !Object.prototype.hasOwnProperty.call(map, columns[i])) {
          map[columns[i]] = target;
          usedTargets.add(target);
          break;
        }
      }
    });

    return map;
  }

  async function submitMapping() {
    if (!currentImportId) return;
    if (!Object.values(currentMappings).includes('name')) {
      showToast('Task Name mapping is required.');
      return;
    }

    showStep('progress');
    setProgressStage('parsing');

    try {
      const body = {
        action: 'submit_mapping',
        import_id: currentImportId,
        field_mappings: currentMappings,
        header_row: detectedColumns?.headerRow ?? 0,
        data_start_row: (detectedColumns?.headerRow ?? 0) + 1,
      };

      const resp = await fetch('/workspace/api/timeplan-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        showError(data.error || 'Mapping submission failed.');
        return;
      }

      // Save profile if checkbox is checked
      if (mappingSaveProfile.checked && mappingProfileName.value.trim()) {
        await saveProfile(mappingProfileName.value.trim());
      }

      showSuccess(data.data);
    } catch (err) {
      console.error('[TPI-4] Submit mapping error:', err);
      showError('Network error. Please try again.');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PROFILES
  // ═══════════════════════════════════════════════════════════════════════════

  async function loadProfiles() {
    try {
      const resp = await fetch(`/workspace/api/timeplan-import?project_id=${projectId}&profiles=true`);
      const data = await resp.json();
      if (data.success && data.data) {
        // Clear existing options (keep first)
        while (profileSelect.options.length > 1) {
          profileSelect.remove(1);
        }
        data.data.forEach(profile => {
          const opt = document.createElement('option');
          opt.value = profile.id;
          opt.textContent = `${profile.profile_name} (${profile.source_format})`;
          profileSelect.appendChild(opt);
        });
      }
    } catch (err) {
      console.error('[TPI-4] Load profiles error:', err);
    }
  }

  async function saveProfile(name) {
    try {
      const resp = await fetch('/workspace/api/timeplan-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_profile',
          import_id: currentImportId,
          profile_name: name,
        }),
      });
      const data = await resp.json();
      if (data.success) {
        showToast('Import profile saved: ' + name);
      }
    } catch (err) {
      console.error('[TPI-4] Save profile error:', err);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // IMPORT HISTORY
  // ═══════════════════════════════════════════════════════════════════════════

  async function loadImportHistory() {
    try {
      const resp = await fetch(`/workspace/api/timeplan-import?project_id=${projectId}`);
      const data = await resp.json();
      if (!data.success || !data.data || data.data.length === 0) {
        historyList.innerHTML = '<div class="px-5 py-4 text-center text-sm text-text-muted">No imports yet.</div>';
        historyCount.textContent = '';
        return;
      }

      historyCount.textContent = data.data.length + ' import' + (data.data.length > 1 ? 's' : '');
      historyList.innerHTML = data.data.map(job => {
        const statusColors = {
          uploaded: 'bg-blue-500/10 text-blue-400',
          analyzing: 'bg-blue-500/10 text-blue-400',
          mapping_required: 'bg-warning/10 text-warning',
          validating: 'bg-blue-500/10 text-blue-400',
          ready: 'bg-success/10 text-success',
          importing: 'bg-blue-500/10 text-blue-400',
          completed: 'bg-success/10 text-success',
          failed: 'bg-danger/10 text-danger',
        };
        const statusLabels = {
          uploaded: 'Uploaded',
          analyzing: 'Analyzing',
          mapping_required: 'Needs Mapping',
          validating: 'Validating',
          ready: 'Ready',
          importing: 'Importing',
          completed: 'Completed',
          failed: 'Failed',
        };
        const colorClass = statusColors[job.status] || 'bg-surface-elevated text-text-muted';
        const label = statusLabels[job.status] || job.status;
        const date = new Date(job.uploaded_at.replace(' ', 'T') + 'Z');
        const dateStr = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

        return `<div class="px-5 py-3 flex items-center justify-between">
          <div class="flex items-center gap-3 min-w-0">
            <span class="text-xs text-text-muted">#${job.import_number}</span>
            <span class="text-sm text-text truncate max-w-[200px]" title="${job.original_file_name}">${job.original_file_name}</span>
            <span class="text-xs text-text-muted">${job.format_display_name}</span>
          </div>
          <div class="flex items-center gap-3">
            <span class="text-xs text-text-muted">${dateStr}</span>
            ${job.tasks_detected ? `<span class="text-xs text-text-muted">${job.tasks_detected} tasks</span>` : ''}
            <span class="inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${colorClass}">${label}</span>
          </div>
        </div>`;
      }).join('');
    } catch (err) {
      console.error('[TPI-4] Load history error:', err);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TOAST (reuse existing pattern if available)
  // ═══════════════════════════════════════════════════════════════════════════

  function showToast(message) {
    if (window.showToast) {
      window.showToast('Import', message);
      return;
    }
    // Fallback toast
    const toast = document.createElement('div');
    toast.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 bg-surface-card border border-border text-text text-sm px-4 py-2 rounded-lg shadow-lg z-[100] transition-opacity';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 2500);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EVENT LISTENERS
  // ═══════════════════════════════════════════════════════════════════════════

  // Open modal
  btnImport.addEventListener('click', openModal);

  // Close modal
  modalClose.addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });

  // File drop zone
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-primary', 'bg-primary/5');
  });
  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-primary', 'bg-primary/5');
  });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-primary', 'bg-primary/5');
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFileSelect(files[0]);
  });

  // File input
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) handleFileSelect(fileInput.files[0]);
  });

  // Remove selected file
  fileRemoveBtn.addEventListener('click', () => {
    selectedFile = null;
    fileSelected.classList.add('hidden');
    dropZone.classList.remove('hidden');
    btnUpload.disabled = true;
    fileInput.value = '';
  });

  // Upload button
  btnUpload.addEventListener('click', startUpload);

  // Submit mapping button
  btnSubmitMapping.addEventListener('click', submitMapping);

  // Continue button (after success)
  btnContinue.addEventListener('click', closeModal);

  // Cancel button
  btnCancel.addEventListener('click', () => {
    if (currentStep === 'success') {
      closeModal();
    } else if (currentImportId && currentStep !== 'error') {
      // Cancel the import job
      fetch('/workspace/api/timeplan-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', import_id: currentImportId }),
      }).catch(() => {});
      closeModal();
    } else {
      closeModal();
    }
  });

  // Retry button
  btnRetry.addEventListener('click', resetToUpload);

  // Save profile checkbox toggle
  mappingSaveProfile.addEventListener('change', () => {
    mappingProfileNameRow.classList.toggle('hidden', !mappingSaveProfile.checked);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // INITIALIZATION
  // ═══════════════════════════════════════════════════════════════════════════

  // Load import history on page load (when timeline tab is shown)
  loadImportHistory();
})();
