import{c as u}from"./material-dropdown.aTjvk9ij.js";import{c as m}from"./coil-visualization.CxT7kRNK.js";const p=document.getElementById("app");p.innerHTML=`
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
            <label class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate ID</button>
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
      </details>`;const s=e=>document.getElementById(e),n=m({container:document.getElementById("coilVis"),highlight:"id"}),b=u({container:document.getElementById("matDropdown"),onSelect:(e,d)=>{n.update({material:d})}});function x(){return b.getDensity()}function i(e){return parseFloat(s(e).value)||0}function g(){n.update({od:i("od"),width:i("width")})}function f(){const e=x(),d=i("weight"),a=i("od"),o=i("width");if(!e||!d||!a||!o)return;const c=a*a-4*d*1e9/(Math.PI*o*e);if(c<=0)return;const t=Math.sqrt(c);if(!isFinite(t)||t<=0)return;n.update({id:t});const r=s("resultCard");r.classList.remove("hidden"),r.classList.remove("result-fade-in"),r.offsetWidth,r.classList.add("result-fade-in");const l=s("resultValue");l.textContent=`${t.toFixed(1)} mm`,l.classList.remove("result-updated"),l.offsetWidth,l.classList.add("result-updated"),s("resultDetails").innerHTML=`<p class="text-text-muted">Weight: ${d} kg</p><p class="text-text-muted">OD: ${a} mm</p><p class="text-text-muted">Width: ${o} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(t/25.4).toFixed(1)} inches</p><p class="text-text-muted">Nearest std: ${t<456?"405":t<559?"508":"610"} mm</p>`,setTimeout(()=>r.scrollIntoView({behavior:"smooth",block:"nearest"}),50)}s("calcBtn").addEventListener("click",f);["od","width"].forEach(e=>s(e).addEventListener("input",g));
