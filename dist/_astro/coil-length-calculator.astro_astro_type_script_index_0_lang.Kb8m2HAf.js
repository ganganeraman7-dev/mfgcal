import{c as b}from"./material-dropdown.aTjvk9ij.js";import{c as g,a as h,b as x}from"./coil-validation.S1nyVHRF.js";import{c as f,d as v}from"./result-actions.B7Bp0VPj.js";const y=document.getElementById("app");y.innerHTML=`
      <div class="grid lg:grid-cols-[1fr_340px] gap-6 mb-8">
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-center"><div id="coilVis" class="w-full"></div></div>
          <div id="resultCardDesktop" class="hidden lg:block"></div>
        </div>
        <div class="space-y-4">
          <div class="bg-surface-card border border-border rounded-xl p-5 space-y-4">
            <label for="matSearch" class="block text-sm text-text-muted font-medium">Material</label>
            <div id="matDropdown"></div>
          </div>
          <div class="bg-surface-card border border-border rounded-xl p-5 space-y-3">
            <label for="weight" class="block"><span class="text-sm text-text-muted">Weight (kg)</span><input id="weight" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 10000" /></label>
            <label for="thickness" class="block"><span class="text-sm text-text-muted">Thickness (mm)</span><input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" /></label>
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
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
      </details>`;const t=e=>document.getElementById(e),c=g({container:document.getElementById("coilVis"),highlight:"none"}),u=b({container:document.getElementById("matDropdown"),onSelect:(e,l)=>{c.update({material:l}),setTimeout(p,0)}});function m(){return u.getDensity()}function r(e){return parseFloat(t(e).value)||0}function k(){c.update({width:r("width"),thickness:r("thickness")})}function w(){const e=m(),l=r("weight"),i=r("thickness"),d=r("width");if(!e||!l||!i||!d)return;const s=l/(d/1e3*i/1e3*e);if(!isFinite(s)||s<=0)return;const a=t("resultCard");a.classList.remove("hidden"),a.classList.remove("result-fade-in"),a.offsetWidth,a.classList.add("result-fade-in");const o=t("resultValue");o.textContent=`${s.toFixed(1)} m`,o.classList.remove("result-updated"),o.offsetWidth,o.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${l} kg</p><p class="text-text-muted">Thickness: ${i} mm</p><p class="text-text-muted">Width: ${d} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(s/1e3).toFixed(3)} km</p><p class="text-text-muted">≈ ${(s*3.281).toFixed(0)} feet</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const n={calculatorName:"Coil Length Calculator",calculatorSlug:"coil-length-calculator",inputs:[{label:"Coil Weight",value:`${l} kg`},{label:"Strip Thickness",value:`${i} mm`},{label:"Strip Width",value:`${d} mm`},{label:"Material",value:u.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Coil Length",value:`${s.toFixed(1)} m`},{label:"Kilometers",value:`${(s/1e3).toFixed(3)} km`},{label:"Feet",value:`${(s*3.281).toFixed(0)} ft`}],formula:"Length = Weight ÷ (Width × Thickness × Density)"};t("copyBtn").addEventListener("click",()=>f(n)),t("pdfBtn").addEventListener("click",()=>v(n)),setTimeout(()=>a.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const L=h({container:t("calcBtn").parentElement,calcBtn:t("calcBtn")});function p(){L.update(x(r("weight"),r("thickness"),r("width"),m()))}t("calcBtn").addEventListener("click",w);["weight","thickness","width"].forEach(e=>t(e).addEventListener("input",()=>{k(),p()}));
