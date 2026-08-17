/**
 * Shared utility for Copy Results, Download PDF, and Save to Workspace across all MfgCal calculators.
 */

export interface ResultActionsConfig {
  calculatorName: string;
  calculatorSlug: string;
  inputs: { label: string; value: string }[];
  results: { label: string; value: string }[];
  formula?: string;
}

// Store last config for save button
let _lastConfig: ResultActionsConfig | null = null;
let _injected = false;

/** Inject Save to Workspace button once next to existing action buttons */
function injectSaveButton() {
  if (_injected) return;
  const pdfBtn = document.getElementById('pdfBtn') || document.getElementById('downloadBtn') || document.getElementById('copyBtn2')?.parentElement?.querySelector('button:last-child');
  const parent = pdfBtn?.parentElement;
  if (!parent) return;
  _injected = true;
  const btn = document.createElement('button');
  btn.id = 'saveToWorkspaceBtn';
  btn.className = (pdfBtn as HTMLElement).className;
  btn.innerHTML = `<svg class="w-4 h-4 inline mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg><span id="saveToWorkspaceText">Save to Workspace</span>`;
  parent.appendChild(btn);
  btn.addEventListener('click', () => {
    if (!_lastConfig) {
      // Trigger copy button to populate config, then save
      const copyBtn = document.getElementById('copyBtn') || document.getElementById('copyBtn2');
      if (copyBtn) copyBtn.click();
    }
    setTimeout(() => { if (_lastConfig) saveToWorkspace(_lastConfig); }, 100);
  });
}

// Try to inject on module load, and watch for dynamic button creation
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectSaveButton);
  } else {
    injectSaveButton();
  }
  // Watch for dynamically created buttons (calculators that render results via JS)
  const obs = new MutationObserver(() => { if (!_injected) injectSaveButton(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
}

/** Reveal the RFQ CTA card after a successful calculation */
let _rfqCtaShown = false;
export function showRfqCta() {
  if (_rfqCtaShown) return;
  const el = document.getElementById('rfqResultCta');
  if (!el) return;
  _rfqCtaShown = true;
  el.classList.remove('hidden');
  el.classList.add('result-fade-in');
}

/** Renders the action buttons HTML. Insert after result display. */
export function renderActionButtons(): string {
  return `<div id="resultActions" class="grid grid-cols-2 xs:grid-cols-3 gap-2 mt-4">
    <button id="copyResultsBtn" class="col-span-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1.5">
      <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      <span id="copyResultsText" class="truncate">Copy</span>
    </button>
    <button id="downloadPdfBtn" class="col-span-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1.5">
      <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      <span id="downloadPdfText" class="truncate">PDF</span>
    </button>
    <button id="saveToWorkspaceBtn" class="col-span-2 xs:col-span-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1.5">
      <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
      <span id="saveToWorkspaceText" class="truncate">Save Calculation</span>
    </button>
  </div>`;
}

/** Copies formatted text to clipboard and shows toast */
export function copyResults(config: ResultActionsConfig) {
  _lastConfig = config;
  injectSaveButton();
  showRfqCta();
  const lines = [
    `MfgCal - ${config.calculatorName}`,
    '',
    ...config.inputs.map(i => `${i.label}: ${i.value}`),
    '',
    ...config.results.map(r => `${r.label}: ${r.value}`),
    '',
    'Calculated using MfgCal',
    `https://mfgcal.com/${config.calculatorSlug}`,
  ];
  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    showToast('Results copied to clipboard');
    const txt = document.getElementById('copyResultsText') || document.getElementById('copyBtn2Text') || document.getElementById('copyText');
    if (txt) { const orig = txt.textContent; txt.textContent = '✓ Copied'; setTimeout(() => txt.textContent = orig, 2000); }
  });
}

/** Opens a print-friendly PDF report */
export function downloadPdf(config: ResultActionsConfig) {
  _lastConfig = config;
  injectSaveButton();
  showRfqCta();
  const date = new Date().toLocaleString();
  const inputRows = config.inputs.map(i => `<tr><td>${i.label}</td><td>${i.value}</td></tr>`).join('');
  const resultRows = config.results.map(r => `<tr><td>${r.label}</td><td><strong>${r.value}</strong></td></tr>`).join('');
  const formulaSection = config.formula ? `<table><tr><th colspan="2">Formula</th></tr><tr><td colspan="2" style="font-family:monospace;font-size:12px">${config.formula}</td></tr></table>` : '';

  const html = `<!DOCTYPE html><html><head><title>${config.calculatorName} - MfgCal</title>
<style>
body{font-family:Arial,sans-serif;padding:40px;color:#1f2328;max-width:650px;margin:0 auto}
h1{font-size:20px;margin:0 0 4px}
.sub{color:#57606a;font-size:12px;margin-bottom:24px}
table{width:100%;border-collapse:collapse;margin-bottom:16px}
th{text-align:left;padding:8px 12px;background:#f6f8fa;border:1px solid #d0d7de;font-size:11px;text-transform:uppercase;color:#57606a;letter-spacing:0.5px}
td{padding:8px 12px;border:1px solid #d0d7de;font-size:13px}
.footer{margin-top:24px;padding-top:12px;border-top:1px solid #d0d7de;font-size:11px;color:#57606a}
@media print{body{padding:20px}}
</style></head><body>
<h1>MfgCal - ${config.calculatorName}</h1>
<p class="sub">${date}</p>
<table><tr><th colspan="2">Input Values</th></tr>${inputRows}</table>
<table><tr><th colspan="2">Results</th></tr>${resultRows}</table>
${formulaSection}
<div class="footer">Generated by ${config.calculatorName} — mfgcal.com/${config.calculatorSlug}</div>
</body></html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 300);
  }
  const txt = document.getElementById('downloadPdfText') || document.getElementById('pdfBtnText');
  if (txt) { txt.textContent = '✓ Opening...'; setTimeout(() => txt.textContent = 'Download PDF', 2000); }
}

/** Show a toast notification */
function showToast(message: string) {
  let toast = document.getElementById('mfgcal-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'mfgcal-toast';
    toast.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-[999] bg-surface-card border border-border text-text px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium opacity-0 transition-opacity duration-300 pointer-events-none';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.remove('opacity-0');
  toast.classList.add('opacity-100');
  setTimeout(() => { toast!.classList.remove('opacity-100'); toast!.classList.add('opacity-0'); }, 2500);
}

/** Save calculation to workspace */
export async function saveToWorkspace(config: ResultActionsConfig) {
  const btn = document.getElementById('saveToWorkspaceText');
  try {
    const res = await fetch('/workspace/calculations/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        calculator_type: config.calculatorSlug,
        inputs: config.inputs,
        results: config.results,
        name: `${config.calculatorName} - ${new Date().toLocaleDateString()}`,
      }),
    });
    const data = await res.json();
    if (data.redirect) { window.location.href = data.redirect; return; }
    if (data.success) {
      showToast('Saved to workspace');
      if (btn) { btn.textContent = '✓ Saved'; setTimeout(() => btn.textContent = 'Save to Workspace', 2000); }
    } else {
      showToast(data.error || 'Failed to save');
    }
  } catch {
    showToast('Login required to save');
    if (btn) { btn.textContent = 'Login Required'; setTimeout(() => btn.textContent = 'Save to Workspace', 2000); }
  }
}

/** Bind action buttons to handlers. Call after rendering result HTML. */
export function bindActionButtons(getConfig: () => ResultActionsConfig | null) {
  document.getElementById('copyResultsBtn')?.addEventListener('click', () => {
    const c = getConfig();
    if (c) copyResults(c);
  });
  document.getElementById('downloadPdfBtn')?.addEventListener('click', () => {
    const c = getConfig();
    if (c) downloadPdf(c);
  });
  document.getElementById('saveToWorkspaceBtn')?.addEventListener('click', () => {
    const c = getConfig();
    if (c) saveToWorkspace(c);
  });
}
