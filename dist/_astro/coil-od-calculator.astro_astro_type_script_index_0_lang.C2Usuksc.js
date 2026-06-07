import{c as n}from"./material-dropdown.Dm-6Fo-H.js";import{c as o}from"./coil-visualization.CxT7kRNK.js";const c=document.getElementById("app");c.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil OD</p>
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
            <label class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate OD</button>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>OD = √((4 × Weight × 10⁹) ÷ (π × Width × Density) + ID²)</strong></p><p class="mt-2">Weight in kg. Width, ID in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const s=e=>document.getElementById(e),l=o({container:document.getElementById("coilVis"),highlight:"od"}),u=n({container:document.getElementById("matDropdown"),onSelect:(e,r)=>{l.update({material:r})}});function m(){return u.getDensity()}function d(e){return parseFloat(s(e).value)||0}function p(){l.update({id:d("id"),width:d("width")})}function b(){const e=m(),r=d("weight"),i=d("id"),a=d("width");if(!e||!r||!i||!a)return;const t=Math.sqrt(4*r*1e9/(Math.PI*a*e)+i*i);!isFinite(t)||t<=0||(l.update({od:t}),s("resultCard").classList.remove("hidden"),s("resultValue").textContent=`${t.toFixed(1)} mm`,s("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">ID: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(t/25.4).toFixed(1)} inches</p><p class="text-text-muted">Radius: ${(t/2).toFixed(0)} mm</p>`)}s("calcBtn").addEventListener("click",b);["id","width"].forEach(e=>s(e).addEventListener("input",p));
