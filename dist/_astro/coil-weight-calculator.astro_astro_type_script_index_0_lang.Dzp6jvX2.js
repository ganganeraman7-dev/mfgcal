import{c as b}from"./material-dropdown.aTjvk9ij.js";import{c as x,a as f,f as g}from"./coil-validation.S1nyVHRF.js";import{c as v,d as y}from"./result-actions.CPR9_k4l.js";const h=document.getElementById("app");h.innerHTML=`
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
            <label for="od" class="block"><span class="text-sm text-text-muted">Outer Diameter – OD (mm)</span><input id="od" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1800" /></label>
            <label for="id" class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Weight</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Weight</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Weight = π × (OD² − ID²) × Width × Density ÷ 4</strong></p><p class="mt-2">OD, ID, Width in mm. Density in kg/m³. Result in kg.</p></div>
      </details>`;const t=e=>document.getElementById(e),c=x({container:document.getElementById("coilVis"),highlight:"weight"}),u=b({container:document.getElementById("matDropdown"),onSelect:(e,s)=>{c.update({material:s}),setTimeout(p,0)}});function m(){return u.getDensity()}function r(e){return parseFloat(t(e).value)||0}function D(){c.update({od:r("od"),id:r("id"),width:r("width")})}function w(){const e=m(),s=r("od"),a=r("id"),i=r("width");if(!e||!s||!a||!i)return;const d=Math.PI*(s*s-a*a)*i*e/4e9;if(!isFinite(d)||d<=0)return;const l=t("resultCard");l.classList.remove("hidden"),l.classList.remove("result-fade-in"),l.offsetWidth,l.classList.add("result-fade-in");const o=t("resultValue");o.textContent=`${d.toFixed(1)} kg`,o.classList.remove("result-updated"),o.offsetWidth,o.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">OD: ${s} mm</p><p class="text-text-muted">ID: ${a} mm</p><p class="text-text-muted">Width: ${i} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(d/1e3).toFixed(2)} metric tons</p><p class="text-text-muted">≈ ${(d*2.205).toFixed(0)} lbs</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const n={calculatorName:"Coil Weight Calculator",calculatorSlug:"coil-weight-calculator",inputs:[{label:"Outer Diameter (OD)",value:`${s} mm`},{label:"Inner Diameter (ID)",value:`${a} mm`},{label:"Strip Width",value:`${i} mm`},{label:"Material",value:u.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Coil Weight",value:`${d.toFixed(1)} kg`},{label:"Metric Tons",value:`${(d/1e3).toFixed(2)} t`},{label:"Pounds",value:`${(d*2.205).toFixed(0)} lbs`}],formula:"Weight = π × (OD² − ID²) × Width × Density ÷ 4"};t("copyBtn").addEventListener("click",()=>v(n)),t("pdfBtn").addEventListener("click",()=>y(n)),setTimeout(()=>l.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const k=f({container:t("calcBtn").parentElement,calcBtn:t("calcBtn")});function p(){k.update(g(r("od"),r("id"),r("width"),m()))}t("calcBtn").addEventListener("click",w);["od","id","width"].forEach(e=>t(e).addEventListener("input",()=>{D(),p()}));
