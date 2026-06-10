import{c as b}from"./material-dropdown.aTjvk9ij.js";import{c as x,a as g,g as f}from"./coil-validation.S1nyVHRF.js";import{c as v,d as y}from"./result-actions.CPR9_k4l.js";const h=document.getElementById("app");h.innerHTML=`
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
            <label for="od" class="block"><span class="text-sm text-text-muted">Outer Diameter – OD (mm)</span><input id="od" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1800" /></label>
            <label for="id" class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Width</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Width</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Width = Weight × 4 × 10⁹ ÷ (π × (OD² − ID²) × Density)</strong></p><p class="mt-2">Weight in kg. OD, ID in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const t=e=>document.getElementById(e),n=x({container:document.getElementById("coilVis"),highlight:"width"}),u=b({container:document.getElementById("matDropdown"),onSelect:(e,d)=>{n.update({material:d}),setTimeout(p,0)}});function m(){return u.getDensity()}function s(e){return parseFloat(t(e).value)||0}function D(){n.update({od:s("od"),id:s("id")})}function w(){const e=m(),d=s("weight"),a=s("od"),l=s("id");if(!e||!d||!a||!l)return;const r=d*4e9/(Math.PI*(a*a-l*l)*e);if(!isFinite(r)||r<=0)return;n.update({width:r});const i=t("resultCard");i.classList.remove("hidden"),i.classList.remove("result-fade-in"),i.offsetWidth,i.classList.add("result-fade-in");const o=t("resultValue");o.textContent=`${r.toFixed(1)} mm`,o.classList.remove("result-updated"),o.offsetWidth,o.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${d} kg</p><p class="text-text-muted">OD: ${a} mm</p><p class="text-text-muted">ID: ${l} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/25.4).toFixed(2)} inches</p><p class="text-text-muted">≈ ${(r/10).toFixed(1)} cm</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const c={calculatorName:"Coil Width Calculator",calculatorSlug:"coil-width-calculator",inputs:[{label:"Coil Weight",value:`${d} kg`},{label:"Outer Diameter (OD)",value:`${a} mm`},{label:"Inner Diameter (ID)",value:`${l} mm`},{label:"Material",value:u.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Strip Width",value:`${r.toFixed(1)} mm`},{label:"Inches",value:`${(r/25.4).toFixed(2)} in`},{label:"Centimeters",value:`${(r/10).toFixed(1)} cm`}],formula:"Width = (4 × Weight) ÷ (π × (OD² − ID²) × Density)"};t("copyBtn").addEventListener("click",()=>v(c)),t("pdfBtn").addEventListener("click",()=>y(c)),setTimeout(()=>i.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const k=g({container:t("calcBtn").parentElement,calcBtn:t("calcBtn")});function p(){k.update(f(s("weight"),s("od"),s("id"),m()))}t("calcBtn").addEventListener("click",w);["weight","od","id"].forEach(e=>t(e).addEventListener("input",()=>{D(),p()}));
