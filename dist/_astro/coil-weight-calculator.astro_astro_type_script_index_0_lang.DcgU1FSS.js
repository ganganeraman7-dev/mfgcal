import{c as o}from"./material-dropdown.Dm-6Fo-H.js";import{c as n}from"./coil-visualization.CxT7kRNK.js";const c=document.getElementById("app");c.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Weight</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-5 space-y-4">
            <label class="block text-sm text-text-muted font-medium">Material</label>
            <div id="matDropdown"></div>
          </div>
          <div class="bg-surface-card border border-border rounded-xl p-5 space-y-3">
            <label class="block"><span class="text-sm text-text-muted">Outer Diameter – OD (mm)</span><input id="od" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1800" /></label>
            <label class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Weight</button>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Weight = π × (OD² − ID²) × Width × Density ÷ 4</strong></p><p class="mt-2">OD, ID, Width in mm. Density in kg/m³. Result in kg.</p></div>
      </details>`;const r=e=>document.getElementById(e),l=n({container:document.getElementById("coilVis"),highlight:"weight"}),u=o({container:document.getElementById("matDropdown"),onSelect:(e,t)=>{l.update({material:t})}});function m(){return u.getDensity()}function s(e){return parseFloat(r(e).value)||0}function p(){l.update({od:s("od"),id:s("id"),width:s("width")})}function b(){const e=m(),t=s("od"),i=s("id"),a=s("width");if(!e||!t||!i||!a)return;const d=Math.PI*(t*t-i*i)*a*e/4e9;!isFinite(d)||d<=0||(r("resultCard").classList.remove("hidden"),r("resultValue").textContent=`${d.toFixed(1)} kg`,r("resultDetails").innerHTML=`<p class="text-text-muted">OD: ${t} mm</p><p class="text-text-muted">ID: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(d/1e3).toFixed(2)} metric tons</p><p class="text-text-muted">≈ ${(d*2.205).toFixed(0)} lbs</p>`)}r("calcBtn").addEventListener("click",b);["od","id","width"].forEach(e=>r(e).addEventListener("input",p));
