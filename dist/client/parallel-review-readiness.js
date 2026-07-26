// Parallel Review Readiness Checklist
// Controls the "Send to Department Review" button and shows live validation status
(function() {
  const section = document.getElementById('parallel-review-readiness');
  if (!section) return;
  const rfqId = section.dataset.rfqId;
  const API_URL = `/workspace/rfqs/${rfqId}/documents/department-handoff/`;

  // Find the "Send to Department Review" advance button
  const advanceForms = document.querySelectorAll('form');
  let advanceBtn = null;
  for (const form of advanceForms) {
    const statusInput = form.querySelector('input[name="new_status"][value="parallel_review"]');
    if (statusInput) {
      advanceBtn = form.querySelector('button[type="submit"]');
      break;
    }
  }

  const checklistEl = document.getElementById('readiness-checklist');
  const summaryEl = document.getElementById('readiness-summary');
  const statusEl = document.getElementById('readiness-status');

  let pollInterval = null;

  async function checkReadiness() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) return;
      const data = await res.json();
      render(data);
    } catch {}
  }

  function render(data) {
    if (!data || !data.validation) return;
    const v = data.validation;
    const depts = data.departments || [];

    const hasDepts = v.departments_total > 0;
    const allHaveTargets = hasDepts && depts.every(d => d.target_date);
    const allHaveDocs = hasDepts && v.all_satisfied;
    const allReady = hasDepts && allHaveTargets && allHaveDocs;

    // Render checklist
    let html = '';
    html += renderCheck(hasDepts, 'At least one department selected', hasDepts ? `${v.departments_total} department${v.departments_total !== 1 ? 's' : ''} selected` : 'No departments assigned yet');
    html += renderCheck(allHaveTargets, 'Target date assigned for every department', allHaveTargets ? 'All dates set' : getDeptsMissingDates(depts));
    html += renderCheck(allHaveDocs, 'At least one document uploaded for every department', allHaveDocs ? `${v.total_documents} document${v.total_documents !== 1 ? 's' : ''} uploaded` : getDeptsMissingDocs(depts));
    checklistEl.innerHTML = html;

    // Render department summary
    if (depts.length > 0) {
      let sHtml = '<div class="space-y-1.5 mt-3 pt-3 border-t border-border/50">';
      for (const dept of depts) {
        const ready = dept.is_satisfied && dept.target_date;
        const icon = ready ? '✓' : '○';
        const color = ready ? 'text-success' : 'text-text-muted';
        sHtml += `<div class="flex items-center justify-between px-1">`;
        sHtml += `<div class="flex items-center gap-2">`;
        sHtml += `<span class="${color} text-xs font-bold">${icon}</span>`;
        sHtml += `<span class="text-xs font-medium text-text-primary">${esc(dept.department_name)}</span>`;
        sHtml += `</div>`;
        sHtml += `<div class="flex items-center gap-3 text-[10px] text-text-muted">`;
        if (dept.target_date) {
          sHtml += `<span>Due: ${fmtDate(dept.target_date)}</span>`;
        } else {
          sHtml += `<span class="text-warning">No date</span>`;
        }
        sHtml += `<span>${dept.document_count} doc${dept.document_count !== 1 ? 's' : ''}</span>`;
        sHtml += `</div></div>`;
      }
      sHtml += '</div>';
      summaryEl.innerHTML = sHtml;
      summaryEl.classList.remove('hidden');
    } else {
      summaryEl.classList.add('hidden');
    }

    // Status message
    if (allReady) {
      statusEl.innerHTML = '<span class="text-success text-xs font-medium">✓ Ready to send for Parallel Department Review</span>';
      statusEl.classList.remove('hidden');
    } else {
      statusEl.classList.add('hidden');
    }

    // Control the advance button
    if (advanceBtn) {
      if (allReady) {
        advanceBtn.disabled = false;
        advanceBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        advanceBtn.title = '';
      } else {
        advanceBtn.disabled = true;
        advanceBtn.classList.add('opacity-50', 'cursor-not-allowed');
        advanceBtn.title = 'Complete all requirements before sending for review';
      }
    }
  }

  function renderCheck(passed, label, detail) {
    const icon = passed
      ? '<svg class="w-3.5 h-3.5 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>'
      : '<svg class="w-3.5 h-3.5 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/></svg>';
    const labelColor = passed ? 'text-text-primary' : 'text-text-muted';
    return `<div class="flex items-start gap-2 py-1">
      ${icon}
      <div>
        <p class="text-xs font-medium ${labelColor}">${label}</p>
        <p class="text-[10px] text-text-muted">${detail}</p>
      </div>
    </div>`;
  }

  function getDeptsMissingDates(depts) {
    const missing = depts.filter(d => !d.target_date).map(d => d.department_name);
    if (missing.length === 0) return 'All dates set';
    return `Missing: ${missing.join(', ')}`;
  }

  function getDeptsMissingDocs(depts) {
    const missing = depts.filter(d => !d.is_satisfied).map(d => d.department_name);
    if (missing.length === 0) return 'All departments have documents';
    return `Missing: ${missing.join(', ')}`;
  }

  function fmtDate(dt) {
    if (!dt) return '—';
    const d = new Date(dt.includes('T') ? dt : dt + 'T00:00:00Z');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  }

  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

  // Initial check
  checkReadiness();

  // Poll every 3 seconds to stay in sync with handoff uploads
  pollInterval = setInterval(checkReadiness, 3000);

  // Also listen for custom events from handoff-ui.js
  window.addEventListener('handoff-updated', checkReadiness);
})();
