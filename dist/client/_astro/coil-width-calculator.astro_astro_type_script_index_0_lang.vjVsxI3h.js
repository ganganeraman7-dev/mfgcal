globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.ClReKEcK.js";import{n as t,t as n}from"./result-actions.BBm30DZH.js";import{c as r,s as i,t as a}from"./coil-validation.C7ll1Rh9.js";var o=document.getElementById(`app`);o.innerHTML=`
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
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate Width</button>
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
      </details>`;var s=e=>document.getElementById(e),c=r({container:document.getElementById(`coilVis`),highlight:`width`}),l=e({container:document.getElementById(`matDropdown`),onSelect:(e,t)=>{c.update({material:t}),setTimeout(h,0)}});function u(){return l.getDensity()}function d(e){return parseFloat(s(e).value)||0}function f(){c.update({od:d(`od`),id:d(`id`)})}function p(){let e=u(),r=d(`weight`),i=d(`od`),a=d(`id`);if(!e||!r||!i||!a)return;let o=r*4e9/(Math.PI*(i*i-a*a)*e);if(!isFinite(o)||o<=0)return;c.update({width:o});let f=s(`resultCard`);f.classList.remove(`hidden`),f.classList.remove(`result-fade-in`),f.offsetWidth,f.classList.add(`result-fade-in`);let p=s(`resultValue`);p.textContent=`${o.toFixed(1)} mm`,p.classList.remove(`result-updated`),p.offsetWidth,p.classList.add(`result-updated`),s(`resultDetails`).innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">OD: ${i} mm</p><p class="text-text-muted">ID: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(o/25.4).toFixed(2)} inches</p><p class="text-text-muted">≈ ${(o/10).toFixed(1)} cm</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;let m={calculatorName:`Coil Width Calculator`,calculatorSlug:`coil-width-calculator`,inputs:[{label:`Coil Weight`,value:`${r} kg`},{label:`Outer Diameter (OD)`,value:`${i} mm`},{label:`Inner Diameter (ID)`,value:`${a} mm`},{label:`Material`,value:l.getName()},{label:`Density`,value:`${e} kg/m³`}],results:[{label:`Strip Width`,value:`${o.toFixed(1)} mm`},{label:`Inches`,value:`${(o/25.4).toFixed(2)} in`},{label:`Centimeters`,value:`${(o/10).toFixed(1)} cm`}],formula:`Width = (4 × Weight) ÷ (π × (OD² − ID²) × Density)`};s(`copyBtn`).addEventListener(`click`,()=>n(m)),s(`pdfBtn`).addEventListener(`click`,()=>t(m)),setTimeout(()=>f.scrollIntoView({behavior:`smooth`,block:`nearest`}),50)}var m=a({container:s(`calcBtn`).parentElement,calcBtn:s(`calcBtn`)});function h(){m.update(i(d(`weight`),d(`od`),d(`id`),u()))}s(`calcBtn`).addEventListener(`click`,p),[`weight`,`od`,`id`].forEach(e=>s(e).addEventListener(`input`,()=>{f(),h()}));