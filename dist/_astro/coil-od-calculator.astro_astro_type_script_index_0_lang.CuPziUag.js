import{c as b}from"./material-dropdown.aTjvk9ij.js";import{c as x,a as g,d as f}from"./coil-validation.S1nyVHRF.js";import{c as v,d as h}from"./result-actions.B7Bp0VPj.js";const y=document.getElementById("app");y.innerHTML=`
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
            <label for="id" class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate OD</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil OD</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>OD = √((4 × Weight × 10⁹) ÷ (π × Width × Density) + ID²)</strong></p><p class="mt-2">Weight in kg. Width, ID in mm. Density in kg/m³. Result in mm.</p></div>
      </details>`;const t=e=>document.getElementById(e),n=x({container:document.getElementById("coilVis"),highlight:"od"}),u=b({container:document.getElementById("matDropdown"),onSelect:(e,d)=>{n.update({material:d}),setTimeout(p,0)}});function m(){return u.getDensity()}function s(e){return parseFloat(t(e).value)||0}function D(){n.update({id:s("id"),width:s("width")})}function w(){const e=m(),d=s("weight"),a=s("id"),l=s("width");if(!e||!d||!a||!l)return;const r=Math.sqrt(4*d*1e9/(Math.PI*l*e)+a*a);if(!isFinite(r)||r<=0)return;n.update({od:r});const i=t("resultCard");i.classList.remove("hidden"),i.classList.remove("result-fade-in"),i.offsetWidth,i.classList.add("result-fade-in");const o=t("resultValue");o.textContent=`${r.toFixed(1)} mm`,o.classList.remove("result-updated"),o.offsetWidth,o.classList.add("result-updated"),t("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${d} kg</p><p class="text-text-muted">ID: ${a} mm</p><p class="text-text-muted">Width: ${l} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/25.4).toFixed(1)} inches</p><p class="text-text-muted">Radius: ${(r/2).toFixed(0)} mm</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;const c={calculatorName:"Coil OD Calculator",calculatorSlug:"coil-od-calculator",inputs:[{label:"Coil Weight",value:`${d} kg`},{label:"Inner Diameter (ID)",value:`${a} mm`},{label:"Strip Width",value:`${l} mm`},{label:"Material",value:u.getName()},{label:"Density",value:`${e} kg/m³`}],results:[{label:"Outer Diameter (OD)",value:`${r.toFixed(1)} mm`},{label:"Inches",value:`${(r/25.4).toFixed(1)} in`},{label:"Radius",value:`${(r/2).toFixed(0)} mm`}],formula:"OD = √((4 × Weight) ÷ (π × Width × Density) + ID²)"};t("copyBtn").addEventListener("click",()=>v(c)),t("pdfBtn").addEventListener("click",()=>h(c)),setTimeout(()=>i.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}const k=g({container:t("calcBtn").parentElement,calcBtn:t("calcBtn")});function p(){k.update(f(s("weight"),s("id"),s("width"),m()))}t("calcBtn").addEventListener("click",w);["weight","id","width"].forEach(e=>t(e).addEventListener("input",()=>{D(),p()}));
