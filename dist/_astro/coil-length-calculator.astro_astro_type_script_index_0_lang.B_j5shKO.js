import{c as n}from"./material-dropdown.Dm-6Fo-H.js";import{c as o}from"./coil-visualization.CxT7kRNK.js";const c=document.getElementById("app");c.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Length</p>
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
            <label class="block"><span class="text-sm text-text-muted">Thickness (mm)</span><input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" /></label>
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Length</button>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Length (m) = Weight (kg) ÷ (Width (m) × Thickness (m) × Density (kg/m³))</strong></p><p class="mt-2">Enter width and thickness in mm—the calculator converts internally.</p></div>
      </details>`;const t=e=>document.getElementById(e),l=o({container:document.getElementById("coilVis"),highlight:"none"}),u=n({container:document.getElementById("matDropdown"),onSelect:(e,s)=>{l.update({material:s})}});function p(){return u.getDensity()}function d(e){return parseFloat(t(e).value)||0}function m(){l.update({width:d("width"),thickness:d("thickness")})}function b(){const e=p(),s=d("weight"),i=d("thickness"),a=d("width");if(!e||!s||!i||!a)return;const r=s/(a/1e3*i/1e3*e);!isFinite(r)||r<=0||(t("resultCard").classList.remove("hidden"),t("resultValue").textContent=`${r.toFixed(1)} m`,t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${s} kg</p><p class="text-text-muted">Thickness: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/1e3).toFixed(3)} km</p><p class="text-text-muted">≈ ${(r*3.281).toFixed(0)} feet</p>`)}t("calcBtn").addEventListener("click",b);["width","thickness"].forEach(e=>t(e).addEventListener("input",m));
