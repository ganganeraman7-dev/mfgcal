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
            <label class="block"><span class="text-sm text-text-muted">Thickness (mm)</span><input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" /></label>
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Length</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Length</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Length (m) = Weight (kg) ÷ (Width (m) × Thickness (m) × Density (kg/m³))</strong></p><p class="mt-2">Enter width and thickness in mm—the calculator converts internally.</p></div>
      </details>`;const t=e=>document.getElementById(e),o=u({container:document.getElementById("coilVis"),highlight:"none"}),p=c({container:document.getElementById("matDropdown"),onSelect:(e,s)=>{o.update({material:s})}});function b(){return p.getDensity()}function i(e){return parseFloat(t(e).value)||0}function x(){o.update({width:i("width"),thickness:i("thickness")})}function g(){const e=b(),s=i("weight"),l=i("thickness"),n=i("width");if(!e||!s||!l||!n)return;const r=s/(n/1e3*l/1e3*e);if(!isFinite(r)||r<=0)return;const d=t("resultCard");d.classList.remove("hidden"),d.classList.remove("result-fade-in"),d.offsetWidth,d.classList.add("result-fade-in");const a=t("resultValue");a.textContent=`${r.toFixed(1)} m`,a.classList.remove("result-updated"),a.offsetWidth,a.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${s} kg</p><p class="text-text-muted">Thickness: ${l} mm</p><p class="text-text-muted">Width: ${n} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/1e3).toFixed(3)} km</p><p class="text-text-muted">≈ ${(r*3.281).toFixed(0)} feet</p>`,setTimeout(()=>d.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}t("calcBtn").addEventListener("click",g);["width","thickness"].forEach(e=>t(e).addEventListener("input",x));
