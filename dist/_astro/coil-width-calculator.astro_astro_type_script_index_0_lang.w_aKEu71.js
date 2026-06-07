import{c as o}from"./material-dropdown.Dm-6Fo-H.js";import{c as n}from"./coil-visualization.CxT7kRNK.js";const c=document.getElementById("app");c.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Width</p>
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
            <label class="block"><span class="text-sm text-text-muted">Weight (kg)</span><input id="weight" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 10000" /></label>
            <label class="block"><span class="text-sm text-text-muted">Outer Diameter – OD (mm)</span><input id="od" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1800" /></label>
            <label class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Width</button>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Width = Weight × 4 × 10⁹ ÷ (π × (OD² − ID²) × Density)</strong></p><p class="mt-2">Weight in kg. OD, ID in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const s=e=>document.getElementById(e),l=n({container:document.getElementById("coilVis"),highlight:"width"}),u=o({container:document.getElementById("matDropdown"),onSelect:(e,r)=>{l.update({material:r})}});function m(){return u.getDensity()}function d(e){return parseFloat(s(e).value)||0}function p(){l.update({od:d("od"),id:d("id")})}function b(){const e=m(),r=d("weight"),i=d("od"),a=d("id");if(!e||!r||!i||!a)return;const t=r*4e9/(Math.PI*(i*i-a*a)*e);!isFinite(t)||t<=0||(l.update({width:t}),s("resultCard").classList.remove("hidden"),s("resultValue").textContent=`${t.toFixed(1)} mm`,s("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">OD: ${i} mm</p><p class="text-text-muted">ID: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(t/25.4).toFixed(2)} inches</p><p class="text-text-muted">≈ ${(t/10).toFixed(1)} cm</p>`)}s("calcBtn").addEventListener("click",b);["od","id"].forEach(e=>s(e).addEventListener("input",p));
