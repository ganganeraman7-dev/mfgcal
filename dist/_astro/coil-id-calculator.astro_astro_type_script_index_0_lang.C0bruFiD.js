import{c as g}from"./material-dropdown.aTjvk9ij.js";import{c as f,a as h,v}from"./coil-validation.S1nyVHRF.js";import{c as y,d as w}from"./result-actions.B7Bp0VPj.js";const D=document.getElementById("app");D.innerHTML=`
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
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate ID</button>
          <div id="errorMsg" class="hidden bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm"></div>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil ID</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>ID = √(OD² − (4 × Weight × 10⁹) ÷ (π × Width × Density))</strong></p><p class="mt-2">Weight in kg. OD, Width in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const t=e=>document.getElementById(e),c=f({container:document.getElementById("coilVis"),highlight:"id"}),p=g({container:document.getElementById("matDropdown"),onSelect:(e,s)=>{c.update({material:s}),setTimeout(x,0)}});function b(){return p.getDensity()}function d(e){return parseFloat(t(e).value)||0}function k(){c.update({od:d("od"),width:d("width")})}function n(e){const s=t("errorMsg");s.textContent=e,s.classList.remove("hidden"),t("resultCard").classList.add("hidden")}function I(){t("errorMsg").classList.add("hidden")}function C(){const e=b(),s=d("weight"),i=d("od"),l=d("width");if(!e||!s||!i||!l){n("Please fill in all fields and select a material.");return}const u=i*i-4*s*1e9/(Math.PI*l*e);if(u<=0){n("Invalid inputs — the specified weight is too high for the given OD, width, and density. The coil cannot physically exist with these dimensions.");return}const r=Math.sqrt(u);if(!isFinite(r)||r<=0){n("Calculation produced an invalid result. Check your inputs.");return}I(),c.update({id:r});const a=t("resultCard");a.classList.remove("hidden"),a.classList.remove("result-fade-in"),a.offsetWidth,a.classList.add("result-fade-in");const o=t("resultValue");o.textContent=`${r.toFixed(1)} mm`,o.classList.remove("result-updated"),o.offsetWidth,o.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${s} kg</p><p class="text-text-muted">OD: ${i} mm</p><p class="text-text-muted">Width: ${l} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/25.4).toFixed(1)} inches</p><p class="text-text-muted">Nearest std: ${r<456?"405":r<559?"508":"610"} mm</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const m={calculatorName:"Coil ID Calculator",calculatorSlug:"coil-id-calculator",inputs:[{label:"Coil Weight",value:`${s} kg`},{label:"Outer Diameter (OD)",value:`${i} mm`},{label:"Strip Width",value:`${l} mm`},{label:"Material",value:p.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Inner Diameter (ID)",value:`${r.toFixed(1)} mm`},{label:"Inches",value:`${(r/25.4).toFixed(1)} in`},{label:"Nearest Standard",value:`${r<456?"405":r<559?"508":"610"} mm`}],formula:"ID = √(OD² − (4 × Weight) ÷ (π × Width × Density))"};t("copyBtn").addEventListener("click",()=>y(m)),t("pdfBtn").addEventListener("click",()=>w(m)),setTimeout(()=>a.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const $=h({container:t("calcBtn").parentElement,calcBtn:t("calcBtn")});function x(){$.update(v(d("weight"),d("od"),d("width"),b()))}t("calcBtn").addEventListener("click",C);["weight","od","width"].forEach(e=>t(e).addEventListener("input",()=>{k(),x()}));
