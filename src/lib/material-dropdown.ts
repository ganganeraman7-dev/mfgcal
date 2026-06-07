import { materials } from './materials';
import type { MaterialGroup } from './materials';

export interface MaterialDropdownOptions {
  container: HTMLElement;
  onSelect: (density: number, name: string, shearStrength?: number) => void;
}

export function createMaterialDropdown({ container, onSelect }: MaterialDropdownOptions) {
  const allItems = materials.flatMap(g => g.items.map(i => ({ ...i, group: g.group })));

  container.innerHTML = `
    <div class="material-dropdown relative">
      <input id="matSearch" type="text" autocomplete="off" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="Search material (e.g. SS304, DP600)" />
      <div id="matList" class="hidden absolute z-50 mt-1 w-full max-h-64 overflow-y-auto bg-surface border border-border rounded-lg shadow-lg"></div>
      <div id="customFields" class="hidden mt-3 space-y-2">
        <input id="customMatName" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary text-sm" placeholder="Material Name (Optional)" />
        <input id="customMatDensity" type="number" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary text-sm" placeholder="Density (kg/m³)" />
      </div>
    </div>`;

  const searchInput = container.querySelector('#matSearch') as HTMLInputElement;
  const listEl = container.querySelector('#matList') as HTMLDivElement;
  const customFields = container.querySelector('#customFields') as HTMLDivElement;
  const customNameInput = container.querySelector('#customMatName') as HTMLInputElement;
  const customDensityInput = container.querySelector('#customMatDensity') as HTMLInputElement;

  let selectedDensity = 0;
  let selectedShearStrength = 0;
  let selectedLabel = '';
  let isOpen = false;

  function renderList(filter = '') {
    const query = filter.toLowerCase();
    let html = '';
    for (const g of materials) {
      const filtered = query
        ? g.items.filter(i => i.name.toLowerCase().includes(query) || g.group.toLowerCase().includes(query))
        : g.items;
      if (filtered.length === 0) continue;
      html += `<div class="px-3 py-1.5 text-xs font-semibold text-text-muted bg-surface-card sticky top-0">${g.group}</div>`;
      for (const item of filtered) {
        const label = item.density ? `${item.name} (${item.density} kg/m³)` : item.name;
        html += `<div class="mat-item px-3 py-2 cursor-pointer hover:bg-surface-card text-sm" data-name="${item.name}" data-density="${item.density}" data-shear="${item.shearStrength}">${label}</div>`;
      }
    }
    listEl.innerHTML = html || '<div class="px-3 py-2 text-sm text-text-muted">No materials found</div>';
  }

  function open() {
    searchInput.value = '';
    searchInput.placeholder = 'Type to search...';
    renderList('');
    listEl.classList.remove('hidden');
    isOpen = true;
  }

  function close() {
    listEl.classList.add('hidden');
    isOpen = false;
    if (!searchInput.value) searchInput.value = selectedLabel;
    searchInput.placeholder = 'Search material (e.g. SS304, DP600)';
  }

  function selectMaterial(name: string, density: number, shearStrength: number) {
    selectedDensity = density;
    selectedShearStrength = shearStrength;
    if (name === 'Custom Material') {
      selectedLabel = 'Custom Material';
      searchInput.value = 'Custom Material';
      customFields.classList.remove('hidden');
    } else {
      selectedLabel = `${name} (${density} kg/m³)`;
      searchInput.value = selectedLabel;
      customFields.classList.add('hidden');
      onSelect(density, name, shearStrength);
    }
    close();
  }

  searchInput.addEventListener('focus', open);
  searchInput.addEventListener('input', () => {
    customFields.classList.add('hidden');
    renderList(searchInput.value);
    if (!isOpen) open();
  });

  listEl.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest('.mat-item') as HTMLElement;
    if (!item) return;
    selectMaterial(item.dataset.name!, Number(item.dataset.density), Number(item.dataset.shear));
  });

  customDensityInput.addEventListener('input', () => {
    const d = parseFloat(customDensityInput.value) || 0;
    if (d > 0) onSelect(d, customNameInput.value || 'Custom Material', 0);
  });
  customNameInput.addEventListener('input', () => {
    const d = parseFloat(customDensityInput.value) || 0;
    if (d > 0) onSelect(d, customNameInput.value || 'Custom Material', 0);
  });

  document.addEventListener('click', (e) => {
    if (!container.contains(e.target as Node)) close();
  });

  // Select first material by default
  const first = materials[0].items[0];
  selectMaterial(first.name, first.density, first.shearStrength);

  return {
    getDensity: () => {
      if (searchInput.value === 'Custom Material') return parseFloat(customDensityInput.value) || 0;
      return selectedDensity;
    },
    getName: () => {
      if (searchInput.value === 'Custom Material') return customNameInput.value || 'Custom Material';
      return searchInput.value.replace(/\s*\(.*?\)\s*$/, '');
    },
    getShearStrength: () => selectedShearStrength
  };
}
