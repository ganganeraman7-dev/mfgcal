// Complete RFQ Archive — Read-Only for ALL departments after Quote Submitted
// Displays all documents grouped by workflow stage. View, Preview, Download only.
(function() {
  const section = document.getElementById('rfq-archive-section');
  if (!section) return;

  const rfqId = section.dataset.rfqId;
  const API_URL = `/workspace/rfqs/${rfqId}/documents/quote-submitted`;
  const DOC_URL = `/workspace/rfqs/${rfqId}/documents`;
  const DOWNLOAD_ALL_URL = `/workspace/rfqs/${rfqId}/documents/download-all`;

  // --- Utilities ---
  function fmtSize(b) { if (!b) return '0 B'; return b < 1024 ? b + ' B' : b < 1048576 ? (b/1024).toFixed(1) + ' KB' : (b/1048576).toFixed(1) + ' MB'; }
  function fmtDate(dt) { if (!dt) return '—'; const d = new Date(dt.includes('Z') ? dt : dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})+' '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}); }
  function fmtDateShort(dt) { if (!dt) return '—'; const d = new Date(dt.includes('Z') ? dt : dt+'Z'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}); }
  function esc(s) { const d = document.createElement('div'); d.textContent = s||''; return d.innerHTML; }

  // --- Load & Render ---
  async function load() {
    const contentArea = document.getElementById('rfq-archive-content');
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to load');
      const data = await res.json();
      render(data, contentArea);
    } catch (e) {
      if (contentArea) contentArea.innerHTML = '<p class="text-xs text-danger p-4">Failed to load archive data.</p>';
    }
  }

  function render(data, contentArea) {
    if (!contentArea) return;
    const stages = data.rfq_package || [];
    const totalDocs = data.documents_summary?.total_documents || 0;
    const stagesWithDocs = stages.filter(s => s.documents.length > 0);
    const totalStages = stages.length;
    const completedStages = stagesWithDocs.length;
    const lastUpdate = data.documents_summary?.latest_upload_date || '';

    let totalSize = 0;
    for (const stage of stages) { for (const doc of stage.documents) { totalSize += doc.file_size || 0; } }

    let html = '<div class="p-4">';

    // Status badges
    html += '<p class="text-xs text-text-muted mb-3">Complete engineering package archived for audit and reference.</p>';
    html += '<div class="flex items-center gap-4 flex-wrap text-[11px] mb-3">';
    html += '<span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Workflow Completed</span>';
    html += '<span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Documents Locked</span>';
    html += '<span class="inline-flex items-center gap-1 text-green-400"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> Read Only</span>';
    html += '</div>';

    // Stats row
    html += '<dl class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">';
    html += '<div class="bg-surface-elevated rounded-lg p-2.5 text-center"><dt class="text-[10px] text-text-muted uppercase">Stages</dt><dd class="text-sm font-bold text-text-primary mt-0.5">' + completedStages + ' / ' + totalStages + '</dd></div>';
    html += '<div class="bg-surface-elevated rounded-lg p-2.5 text-center"><dt class="text-[10px] text-text-muted uppercase">Documents</dt><dd class="text-sm font-bold text-text-primary mt-0.5">' + totalDocs + '</dd></div>';
    html += '<div class="bg-surface-elevated rounded-lg p-2.5 text-center"><dt class="text-[10px] text-text-muted uppercase">Archive Size</dt><dd class="text-sm font-bold text-text-primary mt-0.5">' + fmtSize(totalSize) + '</dd></div>';
    html += '<div class="bg-surface-elevated rounded-lg p-2.5 text-center"><dt class="text-[10px] text-text-muted uppercase">Last Updated</dt><dd class="text-xs font-medium text-text-primary mt-0.5">' + fmtDateShort(lastUpdate) + '</dd></div>';
    html += '</dl>';

    // Action buttons
    html += '<div class="flex items-center gap-2 flex-wrap">';
    html += '<button type="button" id="archive-view-btn" class="px-3 py-2 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5">';
    html += '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>';
    html += 'View Complete Archive</button>';
    html += '<button type="button" id="archive-download-all-btn" class="px-3 py-2 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5">';
    html += '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>';
    html += 'Download Complete RFQ Package</button>';
    html += '</div>';

    html += '</div>';

    // Expandable archive details (HIDDEN by default)
    html += '<div id="archive-details" class="hidden border-t border-border">';
    html += '<div class="p-4">';
    html += '<div class="flex items-center justify-between mb-3">';
    html += '<h4 class="text-xs font-semibold uppercase text-text-muted">Archived Documents by Department</h4>';
    html += '<button type="button" id="archive-collapse-btn" class="text-[11px] text-text-muted hover:text-text-primary transition-colors">Collapse ↑</button>';
    html += '</div>';

    if (stagesWithDocs.length === 0) {
      html += '<div class="text-center py-6 text-text-muted">';
      html += '<svg class="w-8 h-8 mx-auto mb-2 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>';
      html += '<p class="text-xs">No documents have been archived yet.</p>';
      html += '<p class="text-[10px] mt-1">Documents will appear here as they are uploaded during each workflow stage.</p>';
      html += '</div>';
    } else {
      html += '<div class="space-y-1">';
      for (const stage of stagesWithDocs) {
        const docCount = stage.documents.length;
        html += '<details class="border border-border/50 rounded-lg overflow-hidden group/stage">';
        html += '<summary class="px-3 py-2 bg-surface-elevated flex items-center justify-between cursor-pointer list-none select-none hover:bg-surface-elevated/80 transition-colors">';
        html += '<span class="flex items-center gap-2">';
        html += '<svg class="w-3 h-3 text-text-muted transition-transform group-open/stage:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>';
        html += '<span class="text-xs font-medium text-text-primary">' + esc(stage.label) + '</span>';
        html += '<span class="text-[9px] px-1.5 py-0.5 rounded-full bg-green-500/10 text-green-400 font-medium">✓</span>';
        html += '</span>';
        html += '<span class="text-[10px] text-text-muted">' + docCount + ' doc' + (docCount !== 1 ? 's' : '') + '</span>';
        html += '</summary>';
        html += '<div class="border-t border-border/30 divide-y divide-border/30">';
        for (const doc of stage.documents) {
          html += '<div class="px-3 py-2 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors">';
          html += '<div class="min-w-0 flex-1 mr-3">';
          html += '<p class="text-xs font-medium truncate" title="' + esc(doc.document_name || doc.original_name) + '">' + esc(doc.document_name || doc.original_name) + '</p>';
          html += '<p class="text-[10px] text-text-muted mt-0.5">' + esc(doc.uploader_name || 'Unknown') + ' · ' + fmtDate(doc.created_at);
          if (doc.remarks) html += ' · <span class="italic">' + esc(doc.remarks) + '</span>';
          html += '</p></div>';
          html += '<div class="flex items-center gap-2 shrink-0">';
          html += '<a href="' + DOC_URL + '/' + doc.id + '" target="_blank" class="text-[11px] text-primary hover:underline">Preview</a>';
          html += '<a href="' + DOC_URL + '/' + doc.id + '?download=1" class="text-[11px] text-primary hover:underline">Download</a>';
          html += '</div></div>';
        }
        html += '</div></details>';
      }
      html += '</div>';
    }

    html += '</div></div>';

    contentArea.innerHTML = html;

    // Event listeners
    var dlBtn = document.getElementById('archive-download-all-btn');
    if (dlBtn) dlBtn.addEventListener('click', function() { window.location.href = DOWNLOAD_ALL_URL; });

    var viewBtn = document.getElementById('archive-view-btn');
    var details = document.getElementById('archive-details');
    var collapseBtn = document.getElementById('archive-collapse-btn');

    if (viewBtn && details) {
      viewBtn.addEventListener('click', function() {
        details.classList.remove('hidden');
        viewBtn.textContent = '↑ Hide Archive';
      });
    }
    if (collapseBtn && details && viewBtn) {
      collapseBtn.addEventListener('click', function() {
        details.classList.add('hidden');
        viewBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg> View Complete Archive';
      });
    }
  }

  // --- Init ---
  load();
})();
