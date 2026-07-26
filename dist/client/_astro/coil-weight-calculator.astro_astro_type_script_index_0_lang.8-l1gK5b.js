globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.CtWpMxzz.js";import{n as t,t as n}from"./result-actions.BBm30DZH.js";import{c as r,o as i,t as a}from"./coil-validation.BpKD4hVR.js";var o=document.getElementById(`app`);o.innerHTML=`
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
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate Weight</button>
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
      </details>`;var s=e=>document.getElementById(e),c=r({container:document.getElementById(`coilVis`),highlight:`weight`}),l=e({container:document.getElementById(`matDropdown`),onSelect:(e,t)=>{c.update({material:t}),setTimeout(h,0)}});function u(){return l.getDensity()}function d(e){return parseFloat(s(e).value)||0}function f(){c.update({od:d(`od`),id:d(`id`),width:d(`width`)})}function p(){let e=u(),r=d(`od`),i=d(`id`),a=d(`width`);if(!e||!r||!i||!a)return;let o=Math.PI*(r*r-i*i)*a*e/4e9;if(!isFinite(o)||o<=0)return;let c=s(`resultCard`);c.classList.remove(`hidden`),c.classList.remove(`result-fade-in`),c.offsetWidth,c.classList.add(`result-fade-in`);let f=s(`resultValue`);f.textContent=`${o.toFixed(1)} kg`,f.classList.remove(`result-updated`),f.offsetWidth,f.classList.add(`result-updated`),s(`resultDetails`).innerHTML=`<p class="text-text-muted">OD: ${r} mm</p><p class="text-text-muted">ID: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(o/1e3).toFixed(2)} metric tons</p><p class="text-text-muted">≈ ${(o*2.205).toFixed(0)} lbs</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;let p={calculatorName:`Coil Weight Calculator`,calculatorSlug:`coil-weight-calculator`,inputs:[{label:`Outer Diameter (OD)`,value:`${r} mm`},{label:`Inner Diameter (ID)`,value:`${i} mm`},{label:`Strip Width`,value:`${a} mm`},{label:`Material`,value:l.getName()},{label:`Density`,value:`${e} kg/m³`}],results:[{label:`Coil Weight`,value:`${o.toFixed(1)} kg`},{label:`Metric Tons`,value:`${(o/1e3).toFixed(2)} t`},{label:`Pounds`,value:`${(o*2.205).toFixed(0)} lbs`}],formula:`Weight = π × (OD² − ID²) × Width × Density ÷ 4`};s(`copyBtn`).addEventListener(`click`,()=>n(p)),s(`pdfBtn`).addEventListener(`click`,()=>t(p)),setTimeout(()=>c.scrollIntoView({behavior:`smooth`,block:`nearest`}),50)}var m=a({container:s(`calcBtn`).parentElement,calcBtn:s(`calcBtn`)});function h(){m.update(i(d(`od`),d(`id`),d(`width`),u()))}s(`calcBtn`).addEventListener(`click`,p),[`od`,`id`,`width`].forEach(e=>s(e).addEventListener(`input`,()=>{f(),h()}));