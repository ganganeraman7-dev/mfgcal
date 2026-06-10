import{c as x}from"./material-dropdown.aTjvk9ij.js";import{c as f,a as g,e as h}from"./coil-validation.S1nyVHRF.js";import{c as v,d as y}from"./result-actions.CPR9_k4l.js";const D=document.getElementById("app");D.innerHTML=`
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
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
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
      </details>`;const s=e=>document.getElementById(e),c=f({container:document.getElementById("coilVis"),highlight:"thickness"}),m=x({container:document.getElementById("matDropdown"),onSelect:(e,d)=>{c.update({material:d}),setTimeout(b,0)}});function p(){return m.getDensity()}function t(e){return parseFloat(s(e).value)||0}function w(){c.update({od:t("od"),id:t("id"),width:t("width")})}function k(){const e=p(),d=t("weight"),a=t("od"),i=t("id"),o=t("width");if(!e||!d||!a||!i||!o)return;const r=d*4e9/(Math.PI*(a*a-i*i)*o*e);if(!isFinite(r)||r<=0)return;c.update({thickness:r});const l=s("resultCard");l.classList.remove("hidden"),l.classList.remove("result-fade-in"),l.offsetWidth,l.classList.add("result-fade-in");const n=s("resultValue");n.textContent=`${r.toFixed(3)} mm`,n.classList.remove("result-updated"),n.offsetWidth,n.classList.add("result-updated"),s("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${d} kg</p><p class="text-text-muted">OD: ${a} mm</p><p class="text-text-muted">ID: ${i} mm</p><p class="text-text-muted">Width: ${o} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r*1e3).toFixed(0)} microns</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const u={calculatorName:"Coil Thickness Calculator",calculatorSlug:"coil-thickness-calculator",inputs:[{label:"Coil Weight",value:`${d} kg`},{label:"Outer Diameter (OD)",value:`${a} mm`},{label:"Inner Diameter (ID)",value:`${i} mm`},{label:"Strip Width",value:`${o} mm`},{label:"Material",value:m.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Strip Thickness",value:`${r.toFixed(3)} mm`},{label:"Microns",value:`${(r*1e3).toFixed(0)} µm`}],formula:"Thickness = (4 × Weight) ÷ (π × (OD² − ID²) × Width × Density)"};s("copyBtn").addEventListener("click",()=>v(u)),s("pdfBtn").addEventListener("click",()=>y(u)),setTimeout(()=>l.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const I=g({container:s("calcBtn").parentElement,calcBtn:s("calcBtn")});function b(){I.update(h(t("weight"),t("od"),t("id"),t("width"),p()))}s("calcBtn").addEventListener("click",k);["weight","od","id","width"].forEach(e=>s(e).addEventListener("input",()=>{w(),b()}));
