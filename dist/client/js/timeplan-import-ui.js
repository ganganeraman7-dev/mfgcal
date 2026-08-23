/**
 * TPI-4: Timeplan Import UI
 *
 * Client-side logic for the Import Timeplan workflow.
 * Handles: file selection, upload, progress, success/error display, mapping UI, profiles.
 *
 * Requires: projectId variable defined via define:vars in parent page,
 *           OR extractable from the URL path /workspace/projects/{id}/.
 */
(function initTimeplanImport() {
  'use strict';

  // Exit early if import section doesn't exist (permission-gated)
  const importSection = document.getElementById('timeplan-import-section');
  if (!importSection) return;

  // ═══════════════════════════════════════════════════════════════════════════
  // PROJECT ID RESOLUTION
  // ═══════════════════════════════════════════════════════════════════════════
  // Resolve projectId from: 1) global var (define:vars), 2) URL path, 3) data attribute
  function resolveProjectId() {
    // 1. From define:vars (global var set by Astro)
    if (typeof projectId !== 'undefined' && projectId) return projectId;
    // 2. From URL path: /workspace/projects/{uuid}/
    const match = window.location.pathname.match(/\/workspace\/projects\/([^/]+)/);
    if (match && match[1]) return match[1];
    // 3. From data attribute on the import section
    const dataId = importSection.dataset.projectId;
    if (dataId) return dataId;
    return null;
  }

  const _projectId = resolveProjectId();
  if (!_projectId) {
    console.error('[TimeplanImport] Cannot resolve projectId — import disabled');
    return;
  }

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
    const allowed = ['.xlsx', '.xls', '.xml', '.mpp'];
    if (!allowed.includes(ext)) {
      showToast('Unsupported file type. Please select .xlsx, .xls, .xml, or .mpp');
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

  // Upload configuration
  const UPLOAD_CONFIG = {
    TIMEOUT_MS: 120000,        // 2 minutes — generous for large files on slow connections
    MAX_RETRIES: 3,            // Total attempts = 1 initial + 3 retries
    RETRY_BASE_DELAY_MS: 2000, // Exponential backoff: 2s, 4s, 8s
    MAX_FILE_SIZE_MB: 50,
    MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
    WARN_FILE_SIZE_MB: 25,     // Show slow-upload warning above this
    WARN_FILE_SIZE_BYTES: 25 * 1024 * 1024,
  };

  /**
   * Classify an error into a user-friendly category.
   * Returns { type, message, retryable }
   */
  function classifyUploadError(err, resp) {
    // Timeout (AbortController signal)
    if (err && err.name === 'AbortError') {
      return {
        type: 'timeout',
        message: 'Upload timed out. The file may be too large for your current connection speed. Please try again or use a smaller file.',
        retryable: true,
      };
    }

    // HTTP response errors (server responded but with error)
    if (resp) {
      const status = resp.status;
      if (status === 413) {
        return {
          type: 'file_too_large',
          message: 'File is too large for the server. Maximum size is 50 MB.',
          retryable: false,
        };
      }
      if (status === 401 || status === 403) {
        return {
          type: 'auth',
          message: 'Session expired. Please refresh the page and log in again.',
          retryable: false,
        };
      }
      if (status === 524) {
        return {
          type: 'timeout',
          message: 'Server took too long to process the file (timeout). Try uploading a smaller file or try again later.',
          retryable: true,
        };
      }
      if (status >= 500) {
        return {
          type: 'server_error',
          message: 'Server error while processing your file. Our team has been notified. Please try again in a moment.',
          retryable: true,
        };
      }
      if (status === 0) {
        return {
          type: 'network',
          message: 'Could not reach the server. Please check your internet connection.',
          retryable: true,
        };
      }
    }

    // Network-level failures (no response at all)
    if (err) {
      const msg = (err.message || '').toLowerCase();

      if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('network request failed')) {
        return {
          type: 'network',
          message: 'Network connection failed. Please check your internet and try again.',
          retryable: true,
        };
      }
      if (msg.includes('cors') || msg.includes('cross-origin')) {
        return {
          type: 'cors',
          message: 'A cross-origin error occurred. Please refresh the page and try again.',
          retryable: false,
        };
      }
      if (msg.includes('body stream') || msg.includes('body has already been consumed')) {
        return {
          type: 'stream_error',
          message: 'Upload was interrupted. Please try again.',
          retryable: true,
        };
      }
    }

    // Fallback
    return {
      type: 'unknown',
      message: 'An unexpected error occurred during upload. Please try again.',
      retryable: true,
    };
  }

  /**
   * Sleep utility for retry backoff
   */
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Perform the upload fetch with timeout via AbortController.
   * Returns { resp, data } on success, throws on network/timeout failure.
   */
  async function performUploadRequest(formData) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPLOAD_CONFIG.TIMEOUT_MS);

    try {
      const resp = await fetch('/workspace/api/upload-test/', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Try to parse JSON response
      let data = null;
      try {
        const text = await resp.text();
        try {
          data = JSON.parse(text);
        } catch (parseErr) {
          // Server returned non-JSON (crash, HTML error page, etc.)
          const preview = text.substring(0, 200).replace(/<[^>]*>/g, '').trim();
          console.error('[TPI-4] Non-JSON response:', resp.status, preview);
          throw Object.assign(new Error(`Server error (${resp.status}): ${preview || 'Empty response'}`), { resp });
        }
      } catch (readErr) {
        if (readErr.resp) throw readErr;
        throw Object.assign(new Error('Failed to read server response'), { resp });
      }

      return { resp, data };
    } catch (err) {
      clearTimeout(timeoutId);
      // Attach resp if available for classification
      if (err.resp) throw err;
      throw err;
    }
  }

  /**
   * Pre-validate the file before attempting upload.
   * Returns null if valid, or an error message string if invalid.
   */
  function preValidateFile(file) {
    if (!file) return 'No file selected.';

    if (file.size === 0) {
      return 'The selected file is empty (0 bytes). Please choose a valid file.';
    }

    if (file.size > UPLOAD_CONFIG.MAX_FILE_SIZE_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      return `File is too large (${sizeMB} MB). Maximum allowed size is ${UPLOAD_CONFIG.MAX_FILE_SIZE_MB} MB. Please reduce the file size and try again.`;
    }

    const ext = '.' + file.name.split('.').pop().toLowerCase();
    const allowed = ['.xlsx', '.xls', '.xml', '.mpp'];
    if (!allowed.includes(ext)) {
      return `Unsupported file type "${ext}". Supported formats: .xlsx, .xls, .xml, .mpp`;
    }

    return null; // Valid
  }

  async function startUpload() {
    if (!selectedFile) return;

    // ─── Pre-validation ───────────────────────────────────────────────
    const validationError = preValidateFile(selectedFile);
    if (validationError) {
      showError(validationError);
      return;
    }

    // Show warning for large files
    const isLargeFile = selectedFile.size > UPLOAD_CONFIG.WARN_FILE_SIZE_BYTES;

    showStep('progress');
    setProgressStage('uploading');

    // ─── Build FormData ───────────────────────────────────────────────
    const formData = new FormData();
    formData.append('action', 'upload');
    formData.append('file', selectedFile);
    formData.append('project_id', _projectId);
    console.log('[TimeplanImport] upload:start', { fileName: selectedFile.name, fileSize: selectedFile.size, projectId: _projectId });

    const selectedProfile = profileSelect.value;
    if (selectedProfile) {
      formData.append('profile_id', selectedProfile);
    }

    // Simulate progress stages with timing (adjust for large files)
    const progressDelay = isLargeFile ? 2000 : 800;
    const progressTimers = [
      setTimeout(() => setProgressStage('detecting'), progressDelay),
      setTimeout(() => setProgressStage('parsing'), progressDelay * 2),
      setTimeout(() => setProgressStage('building'), progressDelay * 3),
    ];

    // ─── Upload with retry ────────────────────────────────────────────
    let lastError = null;
    let lastResp = null;

    for (let attempt = 0; attempt <= UPLOAD_CONFIG.MAX_RETRIES; attempt++) {
      try {
        if (attempt > 0) {
          // Backoff before retry
          const delay = UPLOAD_CONFIG.RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
          console.log(`[TPI-4] Retry attempt ${attempt}/${UPLOAD_CONFIG.MAX_RETRIES} after ${delay}ms`);
          await sleep(delay);

          // Re-show progress for retry
          setProgressStage('uploading');
        }

        const { resp, data } = await performUploadRequest(formData);
        lastResp = resp;

        // ─── Server responded ─────────────────────────────────────
        if (!resp.ok || !data.success) {
          // Non-retryable server errors
          const classification = classifyUploadError(null, resp);

          if (!classification.retryable || attempt === UPLOAD_CONFIG.MAX_RETRIES) {
            // Use server's error message if available, fall back to our classification
            progressTimers.forEach(clearTimeout);
            showError(data?.error || classification.message);
            return;
          }

          // Retryable server error — loop continues
          lastError = new Error(data?.error || classification.message);
          continue;
        }

        // ─── Success — upload complete, now trigger analysis ──────
        progressTimers.forEach(clearTimeout);
        currentImportId = data.data.id;

        // Upload returned immediately — now call analyze for the heavy processing
        setProgressStage('detecting');
        await triggerAnalysis(data.data.id, data.data.profile_id);
        return; // Done

      } catch (err) {
        lastError = err;
        lastResp = err.resp || null;

        const classification = classifyUploadError(err, lastResp);
        console.error(`[TPI-4] Upload attempt ${attempt + 1} failed [${classification.type}]:`, err.message || err);

        if (!classification.retryable) {
          // Non-retryable error — stop immediately
          progressTimers.forEach(clearTimeout);
          showError(err.message || classification.message);
          return;
        }

        // Last attempt — don't retry, show error
        if (attempt === UPLOAD_CONFIG.MAX_RETRIES) {
          progressTimers.forEach(clearTimeout);
          showError(err.message || classification.message);
          return;
        }

        // Will retry — continue loop
      }
    }

    // Fallback (shouldn't reach here)
    progressTimers.forEach(clearTimeout);
    showError('Upload failed unexpectedly. Please try again.');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ANALYZE (called after upload completes)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Trigger the analyze action as a separate request after upload succeeds.
   * This performs the heavy processing (format detection, column detection, parsing)
   * in its own request cycle, so the upload returns fast.
   */
  async function triggerAnalysis(importId, profileId) {
    try {
      setProgressStage('detecting');

      const analyzeBody = { action: 'analyze', import_id: importId };
      if (profileId) analyzeBody.profile_id = profileId;

      const controller = new AbortController();
      // Analysis can take longer for large files — give it 3 minutes
      const timeoutId = setTimeout(() => controller.abort(), 180000);

      const resp = await fetch('/workspace/api/timeplan-import/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(analyzeBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      let data;
      try {
        data = await resp.json();
      } catch (e) {
        showError('Server returned an invalid response during analysis. Please try again.');
        return;
      }

      if (!resp.ok || !data.success) {
        showError(data.error || 'File analysis failed. Please try again.');
        return;
      }

      setProgressStage('building');

      // Handle the analysis result
      if (data.data.status === 'mapping_required') {
        detectedColumns = data.data.detected_columns || null;
        await loadMappingUI();
      } else {
        showSuccess(data.data);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        showError('File analysis timed out. The file may be too large or complex. Please try a simpler file.');
      } else {
        console.error('[TPI-4] Analysis error:', err);
        showError('Analysis failed. Please try again.');
      }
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
    if (status === 'ready' || status === 'transforming') {
      statusBadge.textContent = 'Ready for validation';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success';
      // TPI-5: Auto-trigger validation
      triggerValidation();
    } else if (status === 'mapping_required') {
      statusBadge.textContent = 'Mapping required';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning';
    } else if (status === 'preview_ready') {
      statusBadge.textContent = 'Preview ready';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success';
    }

    // Refresh history
    loadImportHistory();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TPI-5: VALIDATION & PREVIEW
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * TPI-5: Trigger validation pipeline.
   * Sends the validate action to the API, which runs:
   * transformation → validation → preview generation.
   */
  async function triggerValidation() {
    if (!currentImportId) return;

    showStep('progress');
    setProgressStage('building');
    progressBuilding.querySelector('span').textContent = 'Validating...';

    try {
      const resp = await fetch('/workspace/api/timeplan-import/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'validate', import_id: currentImportId }),
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        // Check if it's a validation failure with preview data
        if (data.data && data.data.preview) {
          showValidationResult(data.data);
        } else {
          showError(data.error || 'Validation failed.');
        }
        return;
      }

      // Show the preview
      showValidationResult(data.data);
    } catch (err) {
      console.error('[TPI-5] Validation error:', err);
      showError('Network error during validation. Please try again.');
    }
  }

  /**
   * TPI-5: Show validation result and preview.
   */
  function showValidationResult(data) {
    const preview = data.preview;
    const validationStatus = data.validation_status;

    // Determine which step to show
    if (validationStatus === 'INVALID') {
      showValidationFailure(preview);
    } else {
      showPreview(preview, validationStatus);
    }
  }

  /**
   * TPI-5: Show validation failure with error details.
   */
  function showValidationFailure(preview) {
    showStep('error');

    const errorCount = preview.validation.errorCount;
    const warningCount = preview.validation.warningCount;
    const errors = preview.validation.errors || [];

    let html = `<div class="space-y-3">
      <div class="flex items-center gap-2 text-danger">
        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/>
        </svg>
        <span class="font-medium">Validation Failed — ${errorCount} error${errorCount !== 1 ? 's' : ''}</span>
      </div>
      <p class="text-sm text-text-muted">The following issues must be resolved before importing:</p>
      <div class="max-h-48 overflow-y-auto space-y-1">`;

    errors.slice(0, 20).forEach(err => {
      html += `<div class="flex items-start gap-2 text-sm py-1">
        <span class="text-danger mt-0.5">✕</span>
        <div>
          <span class="text-text">${escapeHtml(err.message)}</span>
          ${err.taskName ? `<span class="text-text-muted ml-1">(${escapeHtml(err.taskName)})</span>` : ''}
        </div>
      </div>`;
    });

    if (errors.length > 20) {
      html += `<div class="text-xs text-text-muted py-1">...and ${errors.length - 20} more errors</div>`;
    }

    html += `</div>`;
    if (warningCount > 0) {
      html += `<div class="text-xs text-warning mt-2">⚠ ${warningCount} warning${warningCount !== 1 ? 's' : ''} also detected</div>`;
    }
    html += `<p class="text-sm text-text-muted mt-3">Please fix the source file and re-import.</p></div>`;

    errorMessage.innerHTML = html;
  }

  /**
   * TPI-5: Show preview with task/dependency summary and confirm button.
   */
  function showPreview(preview, validationStatus) {
    showStep('success');

    // Update status badge
    if (validationStatus === 'VALID') {
      statusBadge.textContent = '✓ Valid';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success';
    } else if (validationStatus === 'VALID_WITH_WARNINGS') {
      statusBadge.textContent = '⚠ Valid with warnings';
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning';
    }

    // Update stats
    statTasks.textContent = preview.summary.taskCount || 0;
    statMilestones.textContent = preview.summary.milestoneCount || 0;
    statDeps.textContent = preview.summary.dependencyCount || 0;
    formatNameEl.textContent = 'Validated';

    // Add TPI-5 preview details below the stats
    const previewContainer = document.getElementById('import-preview-details');
    if (previewContainer) {
      let html = '';

      // Date range
      if (preview.dateRange.earliestStart || preview.dateRange.latestFinish) {
        html += `<div class="flex items-center gap-2 text-xs text-text-muted">
          <span>📅 ${preview.dateRange.earliestStart || '?'} — ${preview.dateRange.latestFinish || '?'}</span>
          ${preview.dateRange.spanDays ? `<span>(${preview.dateRange.spanDays} days)</span>` : ''}
        </div>`;
      }

      // Hierarchy
      html += `<div class="text-xs text-text-muted">
        📊 ${preview.summary.summaryTaskCount} summary task${preview.summary.summaryTaskCount !== 1 ? 's' : ''} · Max depth: ${preview.hierarchy.maxDepth}
      </div>`;

      // Warnings
      if (preview.validation.warningCount > 0) {
        html += `<div class="mt-2 p-2 bg-warning/5 border border-warning/20 rounded text-xs">
          <div class="text-warning font-medium mb-1">⚠ ${preview.validation.warningCount} warning${preview.validation.warningCount !== 1 ? 's' : ''}</div>
          <div class="space-y-0.5 max-h-24 overflow-y-auto text-text-muted">`;
        preview.validation.warnings.slice(0, 10).forEach(w => {
          html += `<div>• ${escapeHtml(w.message)}</div>`;
        });
        if (preview.validation.warningCount > 10) {
          html += `<div class="text-warning">...and ${preview.validation.warningCount - 10} more</div>`;
        }
        html += `</div></div>`;
      }

      // Preview note
      html += `<div class="mt-3 text-xs text-text-muted italic">
        This is the data that will be imported into the project timeplan.
      </div>`;

      previewContainer.innerHTML = html;
      previewContainer.classList.remove('hidden');
    }

    // Change continue button to "Confirm & Ready"
    btnContinue.textContent = 'Confirm Import';
    btnContinue.onclick = confirmReady;
  }

  /**
   * TPI-5: Confirm the import is ready for execution (TPI-6).
   * This does NOT execute the import — it marks it as ready.
   */
  async function confirmReady() {
    if (!currentImportId) return;

    btnContinue.disabled = true;
    btnContinue.textContent = 'Confirming...';

    try {
      const resp = await fetch('/workspace/api/timeplan-import/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm_ready', import_id: currentImportId }),
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        showError(data.error || 'Failed to confirm import.');
        return;
      }

      // After successful confirmation, immediately execute the import
      statusBadge.textContent = '⏳ Importing...'; 
      statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning';
      btnContinue.textContent = 'Importing...';
      btnContinue.disabled = true;

      // Get project_id from resolved value
      const execProjectId = _projectId;

      try {
        const execResp = await fetch('/workspace/api/timeplan-import/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'execute', import_id: currentImportId, project_id: execProjectId }),
        });

        const execData = await execResp.json();

        if (!execResp.ok || !execData.success) {
          showExecutionFailure(execData.error || 'Import execution failed.');
          return;
        }

        // Show execution success
        showExecutionSuccess(execData.data);
      } catch (err) {
        console.error('[TPI-6] Execution error:', err);
        showExecutionFailure('Network error during import execution. Please check import status.');
      }
    } catch (err) {
      console.error('[TPI-5] Confirm error:', err);
      btnContinue.disabled = false;
      btnContinue.textContent = 'Confirm Import';
      showError('Network error. Please try again.');
    }
  }

  function showExecutionSuccess(data) {
    const summary = data.execution_summary || {};
    statusBadge.textContent = '✓ Import Completed';
    statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success';

    // Update stats with actual created counts
    if (statTasks) statTasks.textContent = summary.tasksCreated || '0';
    if (statMilestones) statMilestones.textContent = summary.milestonesCreated || '0';
    if (statDeps) statDeps.textContent = summary.dependenciesCreated || '0';

    // Show execution result message
    const resultMsg = document.getElementById('import-execution-result');
    if (resultMsg) {
      resultMsg.textContent = data.message || 'Import completed successfully.';
      resultMsg.classList.remove('hidden');
    }

    btnContinue.textContent = 'Close';
    btnContinue.disabled = false;
    btnContinue.onclick = () => {
      closeModal();
      // Refresh timeline data if available
      if (typeof window.refreshTimeline === 'function') window.refreshTimeline();
      if (typeof window.refreshTimeplan === 'function') window.refreshTimeplan();
    };

    showToast('Timeplan imported successfully!');
    loadImportHistory();
  }

  function showExecutionFailure(errorMsg) {
    statusBadge.textContent = '✗ Import Failed';
    statusBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-error/10 text-error';

    const resultMsg = document.getElementById('import-execution-result');
    if (resultMsg) {
      resultMsg.textContent = errorMsg + ' No partial data was created — the import was rolled back.';
      resultMsg.classList.remove('hidden');
      resultMsg.classList.add('text-error');
    }

    btnContinue.textContent = 'Close';
    btnContinue.disabled = false;
    btnContinue.onclick = closeModal;

    loadImportHistory();
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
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
        const resp = await fetch(`/workspace/api/timeplan-import/?import_id=${currentImportId}&mapping=true`);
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

      const resp = await fetch('/workspace/api/timeplan-import/', {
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

      // TPI-5: After successful mapping, auto-trigger validation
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
      const resp = await fetch(`/workspace/api/timeplan-import/?project_id=${_projectId}&profiles=true`);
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
      const resp = await fetch('/workspace/api/timeplan-import/', {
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
      const resp = await fetch(`/workspace/api/timeplan-import/?project_id=${_projectId}`);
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
          transforming: 'bg-blue-500/10 text-blue-400',
          validating: 'bg-blue-500/10 text-blue-400',
          preview_ready: 'bg-primary/10 text-primary',
          ready: 'bg-success/10 text-success',
          importing: 'bg-blue-500/10 text-blue-400',
          completed: 'bg-success/10 text-success',
          failed: 'bg-danger/10 text-danger',
        };
        const statusLabels = {
          uploaded: 'Uploaded',
          analyzing: 'Analyzing',
          mapping_required: 'Needs Mapping',
          transforming: 'Transforming',
          validating: 'Validating',
          preview_ready: 'Preview Ready',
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
      fetch('/workspace/api/timeplan-import/', {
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
