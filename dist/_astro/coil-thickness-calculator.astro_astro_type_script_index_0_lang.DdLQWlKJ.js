import{c}from"./material-dropdown.aTjvk9ij.js";import{c as u}from"./coil-visualization.CxT7kRNK.js";const m=document.getElementById("app");m.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCardDesktop" class="hidden lg:block"></div>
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
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Thickness</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Thickness</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Thickness = Weight × 4e9 ÷ (π × (OD² − ID²) × Width × Density)</strong></p><p class="mt-2">Weight in kg. OD, ID, Width in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const s=e=>document.getElementById(e),n=u({container:document.getElementById("coilVis"),highlight:"thickness"}),p=c({container:document.getElementById("matDropdown"),onSelect:(e,r)=>{n.update({material:r})}});function b(){return p.getDensity()}function t(e){return parseFloat(s(e).value)||0}function x(){n.update({od:t("od"),id:t("id"),width:t("width")})}function g(){const e=b(),r=t("weight"),a=t("od"),l=t("id"),o=t("width");if(!e||!r||!a||!l||!o)return;const d=r*4e9/(Math.PI*(a*a-l*l)*o*e);if(!isFinite(d)||d<=0)return;n.update({thickness:d});const i=s("resultCard");i.classList.remove("hidden"),i.classList.remove("result-fade-in"),i.offsetWidth,i.classList.add("result-fade-in"),s("resultValue").textContent=`${d.toFixed(3)} mm`,s("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">OD: ${a} mm</p><p class="text-text-muted">ID: ${l} mm</p><p class="text-text-muted">Width: ${o} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(d*1e3).toFixed(0)} microns</p>`,setTimeout(()=>i.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}s("calcBtn").addEventListener("click",g);["od","id","width"].forEach(e=>s(e).addEventListener("input",x));
