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
            <label class="block"><span class="text-sm text-text-muted">Outer Diameter – OD (mm)</span><input id="od" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1800" /></label>
            <label class="block"><span class="text-sm text-text-muted">Inner Diameter – ID (mm)</span><input id="id" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 508" /></label>
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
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
      </details>`;const s=e=>document.getElementById(e),n=u({container:document.getElementById("coilVis"),highlight:"weight"}),p=c({container:document.getElementById("matDropdown"),onSelect:(e,t)=>{n.update({material:t})}});function b(){return p.getDensity()}function d(e){return parseFloat(s(e).value)||0}function x(){n.update({od:d("od"),id:d("id"),width:d("width")})}function g(){const e=b(),t=d("od"),a=d("id"),o=d("width");if(!e||!t||!a||!o)return;const r=Math.PI*(t*t-a*a)*o*e/4e9;if(!isFinite(r)||r<=0)return;const i=s("resultCard");i.classList.remove("hidden"),i.classList.remove("result-fade-in"),i.offsetWidth,i.classList.add("result-fade-in");const l=s("resultValue");l.textContent=`${r.toFixed(1)} kg`,l.classList.remove("result-updated"),l.offsetWidth,l.classList.add("result-updated"),s("resultDetails").innerHTML=`<p class="text-text-muted">OD: ${t} mm</p><p class="text-text-muted">ID: ${a} mm</p><p class="text-text-muted">Width: ${o} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(r/1e3).toFixed(2)} metric tons</p><p class="text-text-muted">≈ ${(r*2.205).toFixed(0)} lbs</p>`,setTimeout(()=>i.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}s("calcBtn").addEventListener("click",g);["od","id","width"].forEach(e=>s(e).addEventListener("input",x));
