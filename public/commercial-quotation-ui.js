/**
 * Commercial Quotation — Dynamic Component Management
 *
 * Handles:
 * - Loading existing components from the API
 * - Adding/removing component rows
 * - Calculating totals from yearly volumes (read from API, never from Product Info Quantity)
 * - Displaying calculated Estimated Program Revenue and Total Program Value
 * - Syncing component hidden inputs with the form for server submission
 *
 * All calculations are CLIENT-SIDE PREVIEW ONLY. The server recalculates on save.
 */
(function () {
  // Editable form
  const formContainer = document.getElementById('commercial-quotation-form');
  // View-only container
  const viewContainer = document.getElementById('commercial-quotation-view');

  if (!formContainer && !viewContainer) return;

  const rfqId = (formContainer || viewContainer).dataset.rfqId;
  if (!rfqId) return;

  const API_URL = `/workspace/rfqs/${rfqId}/documents/commercial-quotation`;

  // ─── VIEW-ONLY MODE ───────────────────────────────────────────────────
  if (viewContainer && !formContainer) {
    loadViewData();
    return;
  }

  // ─── EDITABLE MODE ────────────────────────────────────────────────────
  const quantityUnit = formContainer.dataset.quantityUnit || 'pieces';
  const unitLabel = quantityUnit === 'kg' ? 'Kg' : quantityUnit === 'tons' ? 'Tons' : quantityUnit === 'meters' ? 'Mtrs' : 'Pcs';

  const priceInput = document.getElementById('cq-quoted-price');
  const volumeDisplay = document.getElementById('cq-total-volume');
  const componentsList = document.getElementById('cq-components-list');
  const addComponentBtn = document.getElementById('cq-add-component');
  const componentsTotalDisplay = document.getElementById('cq-components-total');
  const programRevenueDisplay = document.getElementById('cq-program-revenue');
  const totalProgramValueDisplay = document.getElementById('cq-total-program-value');

  let yearlyVolumes = [];
  let components = [];

  // Load initial data from the API
  loadEditData();

  async function loadEditData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) return;
      const data = await res.json();

      yearlyVolumes = data.yearly_volumes || [];
      components = (data.components || []).map(c => ({
        component_name: c.component_name,
        amount: c.amount,
      }));

      renderVolume();
      renderComponents();
      recalculate();
    } catch (e) {
      console.error('[commercial-quotation] Failed to load data', e);
    }
  }

  function renderVolume() {
    const totalVolume = yearlyVolumes.reduce((sum, v) => sum + (v.volume || 0), 0);
    if (volumeDisplay) {
      if (totalVolume > 0) {
        volumeDisplay.textContent = `${totalVolume.toLocaleString('en-IN')} ${unitLabel}`;
      } else {
        volumeDisplay.innerHTML = '<span class="text-text-muted text-sm">No yearly volumes configured</span>';
      }
    }
  }

  function renderComponents() {
    if (!componentsList) return;
    componentsList.innerHTML = '';

    components.forEach((c, i) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      row.innerHTML = `
        <input type="text" name="component_name[]" value="${esc(c.component_name)}" placeholder="e.g. Tooling, Assembly Line" required
          class="flex-1 px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" />
        <div class="relative w-40">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">₹</span>
          <input type="number" name="component_amount[]" value="${c.amount || ''}" min="0" step="0.01" placeholder="Amount" required
            class="w-full pl-7 pr-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors cq-amount-input" />
        </div>
        <button type="button" class="p-1.5 text-danger hover:bg-danger/10 rounded-lg transition-colors cq-remove-btn" title="Remove">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      `;
      componentsList.appendChild(row);

      // Attach listeners
      row.querySelector('.cq-remove-btn').addEventListener('click', () => {
        components.splice(i, 1);
        renderComponents();
        recalculate();
      });
      row.querySelector('.cq-amount-input').addEventListener('input', () => {
        components[i].amount = parseFloat(row.querySelector('.cq-amount-input').value) || 0;
        recalculate();
      });
      row.querySelector('input[name="component_name[]"]').addEventListener('input', (e) => {
        components[i].component_name = e.target.value;
      });
    });
  }

  if (addComponentBtn) {
    addComponentBtn.addEventListener('click', () => {
      components.push({ component_name: '', amount: 0 });
      renderComponents();
      // Focus the new name input
      const inputs = componentsList.querySelectorAll('input[name="component_name[]"]');
      if (inputs.length > 0) inputs[inputs.length - 1].focus();
    });
  }

  // Recalculate on price change
  if (priceInput) {
    priceInput.addEventListener('input', recalculate);
  }

  function recalculate() {
    const quotedPrice = parseFloat(priceInput?.value) || 0;
    const totalVolume = yearlyVolumes.reduce((sum, v) => sum + (v.volume || 0), 0);
    const estimatedProgramRevenue = quotedPrice * totalVolume;
    const additionalComponentsTotal = components.reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0);
    const estimatedTotalProgramValue = estimatedProgramRevenue + additionalComponentsTotal;

    if (componentsTotalDisplay) componentsTotalDisplay.textContent = formatINR(additionalComponentsTotal);
    if (programRevenueDisplay) programRevenueDisplay.textContent = formatINR(estimatedProgramRevenue);
    if (totalProgramValueDisplay) totalProgramValueDisplay.textContent = formatINR(estimatedTotalProgramValue);
  }

  // ─── VIEW-ONLY DATA LOADING ───────────────────────────────────────────
  async function loadViewData() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) return;
      const data = await res.json();

      const calc = data.calculations || {};
      const comps = data.components || [];
      const volumes = data.yearly_volumes || [];

      let html = '';

      // Show program volume
      if (calc.total_program_volume > 0) {
        html += `<div class="grid sm:grid-cols-2 gap-3 text-sm mb-3">`;
        html += `<div><span class="text-text-muted text-xs">Total Program Volume</span><p class="font-medium mt-0.5">${calc.total_program_volume.toLocaleString('en-IN')} ${unitLabelFor(data.quantity_unit)}</p></div>`;
        html += `<div><span class="text-text-muted text-xs">Estimated Program Revenue</span><p class="font-semibold mt-0.5">${formatINR(calc.estimated_program_revenue)}</p></div>`;
        html += `</div>`;
      }

      // Show components
      if (comps.length > 0) {
        html += `<div class="mb-3"><span class="text-text-muted text-xs block mb-1">Additional Quote Components</span>`;
        html += `<div class="space-y-1">`;
        comps.forEach(c => {
          html += `<div class="flex justify-between text-xs"><span>${esc(c.component_name)}</span><span class="font-medium">${formatINR(c.amount)}</span></div>`;
        });
        html += `</div>`;
        html += `<div class="flex justify-between text-xs font-medium mt-1 pt-1 border-t border-border/30"><span>Additional Components Total</span><span>${formatINR(calc.additional_components_total)}</span></div>`;
        html += `</div>`;
      }

      // Total program value
      if (calc.estimated_total_program_value > 0) {
        html += `<div class="flex justify-between text-sm font-bold pt-2 border-t border-border/50"><span>Estimated Total Program Value</span><span class="text-primary">${formatINR(calc.estimated_total_program_value)}</span></div>`;
      }

      viewContainer.innerHTML = html || '<p class="text-xs text-text-muted">No program volume data available.</p>';
    } catch (e) {
      viewContainer.innerHTML = '';
    }
  }

  // ─── UTILITIES ─────────────────────────────────────────────────────────
  function formatINR(n) {
    if (!n && n !== 0) return '₹0';
    return '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  function unitLabelFor(unit) {
    if (unit === 'kg') return 'Kg';
    if (unit === 'tons') return 'Tons';
    if (unit === 'meters') return 'Mtrs';
    return 'Pcs';
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }
})();
