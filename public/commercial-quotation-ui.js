/**
 * Commercial Quotation — Summary/Edit toggle + AJAX Save Draft
 */
(function () {
  const formContainer = document.getElementById('commercial-quotation-form');
  const viewContainer = document.getElementById('commercial-quotation-view');
  if (!formContainer && !viewContainer) return;

  const rfqId = (formContainer || viewContainer).dataset.rfqId;
  if (!rfqId) return;
  const API_URL = `/workspace/rfqs/${rfqId}/documents/commercial-quotation`;

  // ─── VIEW-ONLY MODE (BD/Admin/Mgmt) ────────────────────────────────
  if (viewContainer && !formContainer) { loadViewData(); return; }

  // ─── EDITABLE MODE ──────────────────────────────────────────────────
  const quantityUnit = formContainer.dataset.quantityUnit || 'pieces';
  const unitLabel = quantityUnit === 'kg' ? 'Kg' : quantityUnit === 'tons' ? 'Tons' : quantityUnit === 'meters' ? 'Mtrs' : 'Pcs';

  let yearlyVolumes = [];
  let components = [];
  let savedData = null; // track last saved state

  loadEditData();

  async function loadEditData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) return;
      const data = await res.json();
      yearlyVolumes = data.yearly_volumes || [];
      components = (data.components || []).map(c => ({ component_name: c.component_name, amount: c.amount }));
      savedData = {
        quoted_price: data.quoted_price,
        win_probability: data.win_probability,
        commercial_remarks: data.commercial_remarks,
        components: [...components],
        calculations: data.calculations,
      };
      // If draft has been saved (quoted_price exists), show summary
      if (data.quoted_price) {
        renderSummary();
      } else {
        renderEditForm();
      }
    } catch (e) { console.error('[cq] load failed', e); renderEditForm(); }
  }

  // ─── SUMMARY VIEW (after save) ─────────────────────────────────────
  function renderSummary() {
    const calc = savedData.calculations || {};
    let html = '<div class="space-y-2">';

    // Key metrics row
    html += '<dl class="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">';
    html += '<div><dt class="text-text-muted">Quoted Price Per Unit</dt><dd class="font-semibold mt-0.5">₹' + fmt(savedData.quoted_price) + ' / ' + unitLabel.replace('s','') + '</dd></div>';
    html += '<div><dt class="text-text-muted">Total Program Volume</dt><dd class="font-semibold mt-0.5">' + fmt(calc.total_program_volume) + ' ' + unitLabel + '</dd></div>';
    html += '<div><dt class="text-text-muted">Estimated Program Revenue</dt><dd class="font-semibold mt-0.5">' + formatINR(calc.estimated_program_revenue) + '</dd></div>';
    if (savedData.win_probability != null) {
      html += '<div><dt class="text-text-muted">Win Probability</dt><dd class="font-semibold mt-0.5">' + savedData.win_probability + '%</dd></div>';
    }
    if (calc.additional_components_total > 0) {
      html += '<div><dt class="text-text-muted">Additional Components</dt><dd class="font-semibold mt-0.5">' + formatINR(calc.additional_components_total) + '</dd></div>';
    }
    html += '<div><dt class="text-text-muted font-medium">Est. Total Program Value</dt><dd class="font-bold text-primary mt-0.5">' + formatINR(calc.estimated_total_program_value) + '</dd></div>';
    html += '</dl>';

    // Components list (compact)
    if (savedData.components && savedData.components.length > 0) {
      html += '<div class="text-[11px] text-text-muted border-t border-border/30 pt-2 mt-2">';
      html += '<span class="font-medium text-text-primary">Components:</span> ';
      html += savedData.components.map(c => esc(c.component_name) + ' (' + formatINR(c.amount) + ')').join(' · ');
      html += '</div>';
    }

    // Remarks
    if (savedData.commercial_remarks) {
      html += '<div class="text-[11px] text-text-muted border-t border-border/30 pt-1.5"><span class="font-medium text-text-primary">Remarks:</span> ' + esc(savedData.commercial_remarks) + '</div>';
    }

    // Edit button
    html += '<div class="pt-2 border-t border-border/30"><button type="button" id="cq-edit-btn" class="px-3 py-1.5 text-xs border border-border text-text-muted rounded hover:bg-surface-elevated transition-colors">Edit Draft</button></div>';
    html += '</div>';

    formContainer.innerHTML = html;
    document.getElementById('cq-edit-btn')?.addEventListener('click', renderEditForm);
  }

  // ─── EDIT FORM ──────────────────────────────────────────────────────
  function renderEditForm() {
    let html = '<form class="space-y-3" id="cq-form">';
    html += '<input type="hidden" name="action" value="update_commercial" />';

    // Row 1: Price + Volume
    html += '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">';
    html += '<div><label class="block text-xs font-medium text-text-muted mb-1">Quoted Price Per Unit <span class="text-danger">*</span></label>';
    html += '<div class="flex items-center gap-1.5"><div class="relative flex-1"><span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted text-xs">₹</span>';
    html += '<input type="number" step="0.01" min="0" id="cq-quoted-price" value="' + (savedData?.quoted_price || '') + '" placeholder="e.g. 450" class="w-full pl-6 pr-2 py-1.5 bg-surface-elevated border border-border rounded text-sm focus:outline-none focus:border-primary" /></div>';
    html += '<span class="text-xs text-text-muted">/ ' + unitLabel.replace('s','') + '</span></div></div>';
    html += '<div><label class="block text-xs font-medium text-text-muted mb-1">Total Program Volume</label>';
    html += '<div class="flex items-center justify-between px-2.5 py-1.5 bg-surface-elevated border border-border/50 rounded text-sm"><span class="font-semibold" id="cq-total-volume">—</span><span class="text-[9px] text-text-muted">from Yearly Volume</span></div></div>';
    html += '</div>';

    // Components
    html += '<div><label class="block text-xs font-medium text-text-muted mb-1.5">Additional Quote Components</label>';
    html += '<div id="cq-components-list" class="space-y-1.5"></div>';
    html += '<button type="button" id="cq-add-component" class="mt-1.5 px-2.5 py-1 text-[11px] text-primary border border-primary/30 rounded hover:bg-primary/5 transition-colors">+ Add Component</button></div>';

    // Totals
    html += '<div class="px-3 py-2 bg-surface-elevated rounded border border-border/50 text-xs space-y-1">';
    html += '<div class="flex justify-between"><span class="text-text-muted">Additional Components Total</span><span class="font-medium" id="cq-components-total">₹0</span></div>';
    html += '<div class="flex justify-between border-t border-border/30 pt-1"><span class="text-text-muted">Estimated Program Revenue</span><span class="font-semibold" id="cq-program-revenue">₹0</span></div>';
    html += '<div class="flex justify-between"><span class="font-medium">Estimated Total Program Value</span><span class="font-bold text-primary" id="cq-total-program-value">₹0</span></div></div>';

    // Win Prob + Remarks
    html += '<div class="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">';
    html += '<div><label class="block text-xs font-medium text-text-muted mb-1">Win Probability (%)</label>';
    html += '<input type="number" min="0" max="100" id="cq-win-prob" value="' + (savedData?.win_probability || '') + '" placeholder="0-100" class="w-full px-2.5 py-1.5 bg-surface-elevated border border-border rounded text-sm focus:outline-none focus:border-primary" /></div>';
    html += '<div><label class="block text-xs font-medium text-text-muted mb-1">Commercial Remarks</label>';
    html += '<textarea id="cq-remarks" rows="1" placeholder="Any notes..." class="w-full px-2.5 py-1.5 bg-surface-elevated border border-border rounded text-sm focus:outline-none focus:border-primary resize-none">' + esc(savedData?.commercial_remarks || '') + '</textarea></div></div>';

    // Buttons
    html += '<div class="flex items-center gap-3 pt-1">';
    html += '<button type="submit" id="cq-save-btn" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors">Save Draft</button>';
    if (savedData?.quoted_price) {
      html += '<button type="button" id="cq-cancel-btn" class="px-3 py-1.5 text-xs border border-border text-text-muted rounded hover:bg-surface-elevated transition-colors">Cancel</button>';
    }
    html += '<span id="cq-save-status" class="text-[10px] ml-auto"></span></div>';
    html += '</form>';

    formContainer.innerHTML = html;
    attachEditListeners();
    renderVolume();
    renderComponents();
    recalculate();
  }

  function attachEditListeners() {
    const form = document.getElementById('cq-form');
    form?.addEventListener('submit', (e) => { e.preventDefault(); saveDraft(); });
    document.getElementById('cq-add-component')?.addEventListener('click', () => {
      components.push({ component_name: '', amount: 0 });
      renderComponents();
      const inputs = document.querySelectorAll('#cq-components-list .cq-name');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    document.getElementById('cq-quoted-price')?.addEventListener('input', recalculate);
    document.getElementById('cq-cancel-btn')?.addEventListener('click', renderSummary);
  }

  async function saveDraft() {
    const btn = document.getElementById('cq-save-btn');
    const statusEl = document.getElementById('cq-save-status');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
    if (statusEl) { statusEl.textContent = ''; }

    syncComponentsFromDOM();
    const payload = {
      quoted_price: document.getElementById('cq-quoted-price')?.value || null,
      win_probability: document.getElementById('cq-win-prob')?.value || null,
      commercial_remarks: document.getElementById('cq-remarks')?.value || null,
      components: components.filter(c => c.component_name.trim()),
    };

    try {
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Save failed'); }
      const data = await res.json();
      // Update saved state
      savedData = {
        quoted_price: parseFloat(payload.quoted_price) || null,
        win_probability: payload.win_probability ? parseInt(payload.win_probability) : null,
        commercial_remarks: payload.commercial_remarks,
        components: components.filter(c => c.component_name.trim()),
        calculations: data.calculations,
      };
      // Switch to summary view
      renderSummary();
    } catch (e) {
      if (statusEl) { statusEl.textContent = '✗ ' + (e.message || 'Error'); statusEl.className = 'text-[10px] text-danger ml-auto font-medium'; }
      if (btn) { btn.disabled = false; btn.textContent = 'Save Draft'; }
    }
  }

  function syncComponentsFromDOM() {
    components = [];
    document.querySelectorAll('#cq-components-list .cq-row').forEach(row => {
      const name = row.querySelector('.cq-name')?.value?.trim() || '';
      const amount = parseFloat(row.querySelector('.cq-amount')?.value) || 0;
      components.push({ component_name: name, amount });
    });
  }

  function renderVolume() {
    const el = document.getElementById('cq-total-volume');
    const total = yearlyVolumes.reduce((s, v) => s + (v.volume || 0), 0);
    if (el) el.textContent = total > 0 ? fmt(total) + ' ' + unitLabel : 'No volumes';
  }

  function renderComponents() {
    const list = document.getElementById('cq-components-list');
    if (!list) return;
    list.innerHTML = '';
    components.forEach((c, i) => {
      const row = document.createElement('div');
      row.className = 'cq-row flex items-center gap-2';
      row.innerHTML =
        '<input type="text" class="cq-name flex-1 px-2.5 py-1.5 bg-surface-elevated border border-border rounded text-sm focus:outline-none focus:border-primary" value="' + esc(c.component_name) + '" placeholder="e.g. Tooling" />' +
        '<div class="relative w-36"><span class="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted text-xs">₹</span><input type="number" class="cq-amount w-full pl-5 pr-2 py-1.5 bg-surface-elevated border border-border rounded text-sm focus:outline-none focus:border-primary" value="' + (c.amount || '') + '" min="0" step="0.01" /></div>' +
        '<button type="button" class="cq-rm p-1 text-danger/60 hover:text-danger hover:bg-danger/10 rounded transition-colors"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>';
      list.appendChild(row);
      row.querySelector('.cq-rm').addEventListener('click', () => { components.splice(i, 1); renderComponents(); recalculate(); });
      row.querySelector('.cq-amount').addEventListener('input', (e) => { components[i].amount = parseFloat(e.target.value) || 0; recalculate(); });
      row.querySelector('.cq-name').addEventListener('input', (e) => { components[i].component_name = e.target.value; });
    });
  }

  function recalculate() {
    const price = parseFloat(document.getElementById('cq-quoted-price')?.value) || 0;
    const vol = yearlyVolumes.reduce((s, v) => s + (v.volume || 0), 0);
    const rev = price * vol;
    const compTotal = components.reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
    const el1 = document.getElementById('cq-components-total');
    const el2 = document.getElementById('cq-program-revenue');
    const el3 = document.getElementById('cq-total-program-value');
    if (el1) el1.textContent = formatINR(compTotal);
    if (el2) el2.textContent = formatINR(rev);
    if (el3) el3.textContent = formatINR(rev + compTotal);
  }

  // ─── VIEW-ONLY (BD/Admin/Mgmt read-only page) ──────────────────────
  async function loadViewData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) return;
      const data = await res.json();
      const calc = data.calculations || {};
      const comps = data.components || [];
      let html = '';
      if (calc.total_program_volume > 0) {
        html += '<div class="grid grid-cols-2 gap-2 text-xs mb-2">';
        html += '<div><span class="text-text-muted">Total Program Volume</span><p class="font-medium">' + fmt(calc.total_program_volume) + ' ' + unitLabelFor(data.quantity_unit) + '</p></div>';
        html += '<div><span class="text-text-muted">Est. Program Revenue</span><p class="font-semibold">' + formatINR(calc.estimated_program_revenue) + '</p></div></div>';
      }
      if (comps.length > 0) {
        html += '<div class="text-xs space-y-0.5 mb-2">';
        comps.forEach(c => { html += '<div class="flex justify-between"><span>' + esc(c.component_name) + '</span><span class="font-medium">' + formatINR(c.amount) + '</span></div>'; });
        html += '<div class="flex justify-between font-medium pt-1 border-t border-border/30"><span>Additional Total</span><span>' + formatINR(calc.additional_components_total) + '</span></div></div>';
      }
      if (calc.estimated_total_program_value > 0) {
        html += '<div class="flex justify-between text-xs font-bold pt-1 border-t border-border/50"><span>Est. Total Program Value</span><span class="text-primary">' + formatINR(calc.estimated_total_program_value) + '</span></div>';
      }
      viewContainer.innerHTML = html || '<p class="text-[10px] text-text-muted">No program data.</p>';
    } catch (e) { viewContainer.innerHTML = ''; }
  }

  // ─── Utilities ──────────────────────────────────────────────────────
  function formatINR(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-IN'); }
  function unitLabelFor(u) { return u === 'kg' ? 'Kg' : u === 'tons' ? 'Tons' : u === 'meters' ? 'Mtrs' : 'Pcs'; }
  function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
})();
