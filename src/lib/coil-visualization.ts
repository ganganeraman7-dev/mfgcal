/**
 * Premium 3D Isometric Coil Visualization
 * Renders a realistic industrial coil with metallic gradients, shadows,
 * animated dimension lines, material-based coloring, and interactive tooltips.
 */

export interface CoilVisOptions {
  container: HTMLElement;
  highlight?: 'od' | 'id' | 'width' | 'thickness' | 'weight' | 'length' | 'none';
}

export interface CoilVisState {
  od: number;
  id: number;
  width: number;
  thickness?: number;
  material?: string;
}

const MATERIAL_COLORS: Record<string, { base: string; light: string; dark: string; shine: string }> = {
  steel:     { base: '#6b7280', light: '#9ca3af', dark: '#374151', shine: '#d1d5db' },
  galv:      { base: '#8b99a8', light: '#c4cdd6', dark: '#5a6a7a', shine: '#e8edf2' },
  stainless: { base: '#94a3b8', light: '#cbd5e1', dark: '#475569', shine: '#f1f5f9' },
  aluminium: { base: '#a8b5c4', light: '#d4dce6', dark: '#6b7d8f', shine: '#f0f4f8' },
  copper:    { base: '#c77b4a', light: '#e8a87c', dark: '#8b4513', shine: '#f4c794' },
  brass:     { base: '#c5a847', light: '#e6d06c', dark: '#8b7a1e', shine: '#f5e89a' },
};

function getMaterialTheme(material?: string) {
  if (!material) return MATERIAL_COLORS.steel;
  const m = material.toLowerCase();
  if (m.includes('copper')) return MATERIAL_COLORS.copper;
  if (m.includes('brass')) return MATERIAL_COLORS.brass;
  if (m.includes('al ') || m.includes('alumin')) return MATERIAL_COLORS.aluminium;
  if (m.includes('ss') || m.includes('stainless')) return MATERIAL_COLORS.stainless;
  if (m.includes('gi') || m.includes('eg') || m.includes('ga') || m.includes('galv')) return MATERIAL_COLORS.galv;
  return MATERIAL_COLORS.steel;
}

export function createCoilVisualization({ container, highlight = 'none' }: CoilVisOptions) {
  let state: CoilVisState = { od: 0, id: 0, width: 0 };
  let currentHighlight = highlight;

  // Create wrapper with tooltip
  container.innerHTML = `<div class="coil-vis-wrap" style="position:relative;width:100%;"><div class="coil-vis-tooltip" style="display:none;position:absolute;z-index:50;background:#1c2128;border:1px solid #30363d;border-radius:8px;padding:8px 12px;font-size:12px;color:#e6edf3;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);white-space:nowrap;"></div><div class="coil-vis-svg"></div></div>`;

  const wrap = container.querySelector('.coil-vis-wrap') as HTMLElement;
  const tooltip = container.querySelector('.coil-vis-tooltip') as HTMLElement;
  const svgContainer = container.querySelector('.coil-vis-svg') as HTMLElement;

  function render() {
    const theme = getMaterialTheme(state.material);
    const od = state.od || 180, id = state.id || 50, w = state.width || 120;

    // Scale to fit viewBox
    const maxR = 80;
    const scale = maxR / Math.max(od / 2, 1);
    const r = (od / 2) * scale;
    const ri = (id / 2) * scale;
    const depth = Math.min(Math.max(w * scale * 0.22, 16), 45);

    // Isometric center
    const cx = 155, cy = 82;
    const uid = `coil_${Date.now()}`;

    const hlColor = '#1a73e8';
    const dimColor = '#8b949e';
    const isHL = (t: string) => currentHighlight === t;

    // Build coil wraps (concentric rings for realism)
    const wraps = Math.min(Math.floor((r - ri) / 3), 12);
    let wrapPaths = '';
    for (let i = 0; i < wraps; i++) {
      const wr = ri + (r - ri) * (i / wraps);
      const opacity = 0.15 + (i % 2) * 0.08;
      wrapPaths += `<circle cx="${cx}" cy="${cy}" r="${wr}" fill="none" stroke="${theme.dark}" stroke-width="0.5" opacity="${opacity}"/>`;
    }

    // Dimension lines with animation class
    const odActive = isHL('od') ? `class="coil-dim-active"` : '';
    const idActive = isHL('id') ? `class="coil-dim-active"` : '';
    const wActive = isHL('width') ? `class="coil-dim-active"` : '';
    const tActive = isHL('thickness') ? `class="coil-dim-active"` : '';
    const odColor = isHL('od') ? hlColor : dimColor;
    const idColor = isHL('id') ? hlColor : dimColor;
    const wColor = isHL('width') ? hlColor : dimColor;
    const tColor = isHL('thickness') ? hlColor : dimColor;

    const odText = state.od ? `${state.od} mm` : 'OD';
    const idText = state.id ? `${state.id} mm` : 'ID';
    const wText = state.width ? `${state.width} mm` : 'Width';

    svgContainer.innerHTML = `<svg viewBox="0 0 310 185" class="w-full h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3D coil visualization showing dimensions">
      <defs>
        <!-- Metallic gradient for coil body -->
        <radialGradient id="${uid}_metal" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${theme.shine}"/>
          <stop offset="40%" stop-color="${theme.light}"/>
          <stop offset="75%" stop-color="${theme.base}"/>
          <stop offset="100%" stop-color="${theme.dark}"/>
        </radialGradient>
        <!-- Inner hole gradient -->
        <radialGradient id="${uid}_hole" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0d1117"/>
          <stop offset="80%" stop-color="#161b22"/>
          <stop offset="100%" stop-color="${theme.dark}"/>
        </radialGradient>
        <!-- Side gradient for 3D depth -->
        <linearGradient id="${uid}_side" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${theme.base}"/>
          <stop offset="50%" stop-color="${theme.dark}"/>
          <stop offset="100%" stop-color="${theme.base}" stop-opacity="0.7"/>
        </linearGradient>
        <!-- Shadow filter -->
        <filter id="${uid}_shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="2" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
        </filter>
        <!-- Glow filter for active dimension -->
        <filter id="${uid}_glow">
          <feGaussianBlur stdDeviation="2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- Drop shadow ellipse -->
      <ellipse cx="${cx + 3}" cy="${cy + depth + 8}" rx="${r * 0.85}" ry="${r * 0.22}" fill="#000" opacity="0.2"/>

      <!-- 3D Side/Depth (cylinder side) -->
      <path d="M${cx - r},${cy} L${cx - r},${cy + depth} A${r},${r * 0.25} 0 0,0 ${cx + r},${cy + depth} L${cx + r},${cy} A${r},${r * 0.25} 0 0,1 ${cx - r},${cy}" fill="url(#${uid}_side)" stroke="${theme.dark}" stroke-width="0.5"/>

      <!-- Inner hole side depth -->
      <path d="M${cx - ri},${cy} L${cx - ri},${cy + depth} A${ri},${ri * 0.25} 0 0,0 ${cx + ri},${cy + depth} L${cx + ri},${cy}" fill="#0d1117" opacity="0.8" stroke="${theme.dark}" stroke-width="0.3"/>

      <!-- Bottom ellipse rim -->
      <ellipse cx="${cx}" cy="${cy + depth}" rx="${r}" ry="${r * 0.25}" fill="${theme.dark}" stroke="${theme.dark}" stroke-width="0.5" opacity="0.5"/>

      <!-- Top face (main coil face) -->
      <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.25}" fill="url(#${uid}_metal)" stroke="${theme.dark}" stroke-width="1" filter="url(#${uid}_shadow)"/>

      <!-- Concentric wraps on top face -->
      ${Array.from({ length: wraps }, (_, i) => {
        const wr = ri + (r - ri) * (i / wraps);
        return `<ellipse cx="${cx}" cy="${cy}" rx="${wr}" ry="${wr * 0.25}" fill="none" stroke="${theme.dark}" stroke-width="0.4" opacity="${0.2 + (i % 2) * 0.1}"/>`;
      }).join('')}

      <!-- Inner mandrel hole -->
      <ellipse cx="${cx}" cy="${cy}" rx="${ri}" ry="${ri * 0.25}" fill="url(#${uid}_hole)" stroke="${theme.dark}" stroke-width="0.8"/>

      <!-- Highlight ring on top -->
      <ellipse cx="${cx}" cy="${cy}" rx="${(r + ri) / 2}" ry="${(r + ri) / 2 * 0.25}" fill="none" stroke="${theme.shine}" stroke-width="0.5" opacity="0.3"/>

      <!-- OD Dimension Line -->
      <g ${odActive} data-dim="od" style="cursor:pointer;">
        ${isHL('od') ? `<line x1="${cx - r}" y1="${cy + depth + 28}" x2="${cx + r}" y2="${cy + depth + 28}" stroke="${odColor}" stroke-width="2" filter="url(#${uid}_glow)"/>` : ''}
        <line x1="${cx - r}" y1="${cy + depth + 28}" x2="${cx + r}" y2="${cy + depth + 28}" stroke="${odColor}" stroke-width="${isHL('od') ? 2 : 1}"/>
        <line x1="${cx - r}" y1="${cy + depth + 22}" x2="${cx - r}" y2="${cy + depth + 34}" stroke="${odColor}" stroke-width="1"/>
        <line x1="${cx + r}" y1="${cy + depth + 22}" x2="${cx + r}" y2="${cy + depth + 34}" stroke="${odColor}" stroke-width="1"/>
        <polygon points="${cx - r + 5},${cy + depth + 26} ${cx - r},${cy + depth + 28} ${cx - r + 5},${cy + depth + 30}" fill="${odColor}"/>
        <polygon points="${cx + r - 5},${cy + depth + 26} ${cx + r},${cy + depth + 28} ${cx + r - 5},${cy + depth + 30}" fill="${odColor}"/>
        <text x="${cx}" y="${cy + depth + 44}" text-anchor="middle" fill="${odColor}" font-size="10" font-weight="${isHL('od') ? 'bold' : 'normal'}" font-family="Inter,sans-serif">${odText}</text>
      </g>

      <!-- ID Dimension Line -->
      <g ${idActive} data-dim="id" style="cursor:pointer;">
        ${isHL('id') ? `<line x1="${cx - ri}" y1="${cy}" x2="${cx + ri}" y2="${cy}" stroke="${idColor}" stroke-width="2" filter="url(#${uid}_glow)"/>` : ''}
        <line x1="${cx - ri}" y1="${cy}" x2="${cx + ri}" y2="${cy}" stroke="${idColor}" stroke-width="${isHL('id') ? 2 : 1}" stroke-dasharray="${isHL('id') ? 'none' : '4,2'}"/>
        <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="${idColor}" font-size="9" font-weight="${isHL('id') ? 'bold' : 'normal'}" font-family="Inter,sans-serif">${idText}</text>
      </g>

      <!-- Width Dimension Line (vertical/depth) -->
      <g ${wActive} data-dim="width" style="cursor:pointer;">
        ${isHL('width') ? `<line x1="${cx + r + 18}" y1="${cy}" x2="${cx + r + 18}" y2="${cy + depth}" stroke="${wColor}" stroke-width="2" filter="url(#${uid}_glow)"/>` : ''}
        <line x1="${cx + r + 18}" y1="${cy}" x2="${cx + r + 18}" y2="${cy + depth}" stroke="${wColor}" stroke-width="${isHL('width') ? 2 : 1}"/>
        <line x1="${cx + r + 12}" y1="${cy}" x2="${cx + r + 24}" y2="${cy}" stroke="${wColor}" stroke-width="1"/>
        <line x1="${cx + r + 12}" y1="${cy + depth}" x2="${cx + r + 24}" y2="${cy + depth}" stroke="${wColor}" stroke-width="1"/>
        <polygon points="${cx + r + 16},${cy + 5} ${cx + r + 18},${cy} ${cx + r + 20},${cy + 5}" fill="${wColor}"/>
        <polygon points="${cx + r + 16},${cy + depth - 5} ${cx + r + 18},${cy + depth} ${cx + r + 20},${cy + depth - 5}" fill="${wColor}"/>
        <text x="${cx + r + 30}" y="${cy + depth / 2 + 3}" fill="${wColor}" font-size="9" font-weight="${isHL('width') ? 'bold' : 'normal'}" font-family="Inter,sans-serif">${wText}</text>
      </g>

      <!-- Thickness indicator (radial) -->
      ${state.thickness || isHL('thickness') ? `
      <g ${tActive} data-dim="thickness" style="cursor:pointer;">
        <line x1="${cx}" y1="${cy - ri * 0.25}" x2="${cx}" y2="${cy - r * 0.25}" stroke="${tColor}" stroke-width="${isHL('thickness') ? 2.5 : 1.5}" ${isHL('thickness') ? `filter="url(#${uid}_glow)"` : ''}/>
        <polygon points="${cx - 3},${cy - ri * 0.25 - 4} ${cx},${cy - ri * 0.25} ${cx + 3},${cy - ri * 0.25 - 4}" fill="${tColor}"/>
        <polygon points="${cx - 3},${cy - r * 0.25 + 4} ${cx},${cy - r * 0.25} ${cx + 3},${cy - r * 0.25 + 4}" fill="${tColor}"/>
        <text x="${cx + 8}" y="${cy - (ri + r) * 0.25 / 2 + 2}" fill="${tColor}" font-size="9" font-weight="${isHL('thickness') ? 'bold' : 'normal'}" font-family="Inter,sans-serif">${state.thickness ? state.thickness.toFixed(2) + ' mm' : 't'}</text>
      </g>` : ''}
    </svg>
    <style>
      .coil-dim-active line, .coil-dim-active text { transition: all 0.3s ease; }
      .coil-vis-svg svg { transition: all 0.4s ease; }
      @keyframes coilPulse { 0%,100%{ opacity:1; } 50%{ opacity:0.6; } }
      .coil-dim-active { animation: coilPulse 2s ease-in-out infinite; }
    </style>`;

    // Tooltip interactions
    const dimGroups = svgContainer.querySelectorAll('[data-dim]');
    dimGroups.forEach(g => {
      g.addEventListener('mouseenter', (e) => {
        const dim = (g as HTMLElement).dataset.dim!;
        const labels: Record<string, string> = {
          od: `Outside Diameter – The total outer diameter of the coil${state.od ? ': ' + state.od + ' mm' : ''}`,
          id: `Inside Diameter – The mandrel/core bore diameter${state.id ? ': ' + state.id + ' mm' : ''}`,
          width: `Strip Width – The width of the metal strip${state.width ? ': ' + state.width + ' mm' : ''}`,
          thickness: `Strip Thickness – Material gauge${state.thickness ? ': ' + state.thickness.toFixed(3) + ' mm' : ''}`
        };
        tooltip.textContent = labels[dim] || '';
        tooltip.style.display = 'block';
      });
      g.addEventListener('mousemove', (e) => {
        const rect = wrap.getBoundingClientRect();
        const me = e as MouseEvent;
        tooltip.style.left = (me.clientX - rect.left + 12) + 'px';
        tooltip.style.top = (me.clientY - rect.top - 30) + 'px';
      });
      g.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
    });
  }

  function update(newState: Partial<CoilVisState>) {
    state = { ...state, ...newState };
    render();
  }

  function setHighlight(hl: CoilVisOptions['highlight']) {
    currentHighlight = hl || 'none';
    render();
  }

  render();

  return { update, setHighlight, getState: () => state };
}
