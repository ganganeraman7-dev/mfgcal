globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.ClReKEcK.js";import{n as t,t as n}from"./result-actions.BBm30DZH.js";import{c as r,n as i,t as a}from"./coil-validation.C7ll1Rh9.js";var o=document.getElementById(`app`);o.innerHTML=`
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
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate ID</button>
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
      </details>`;var s=e=>document.getElementById(e),c=r({container:document.getElementById(`coilVis`),highlight:`id`}),l=e({container:document.getElementById(`matDropdown`),onSelect:(e,t)=>{c.update({material:t}),setTimeout(_,0)}});function u(){return l.getDensity()}function d(e){return parseFloat(s(e).value)||0}function f(){c.update({od:d(`od`),width:d(`width`)})}function p(e){let t=s(`errorMsg`);t.textContent=e,t.classList.remove(`hidden`),s(`resultCard`).classList.add(`hidden`)}function m(){s(`errorMsg`).classList.add(`hidden`)}function h(){let e=u(),r=d(`weight`),i=d(`od`),a=d(`width`);if(!e||!r||!i||!a){p(`Please fill in all fields and select a material.`);return}let o=i*i-4*r*1e9/(Math.PI*a*e);if(o<=0){p(`Invalid inputs — the specified weight is too high for the given OD, width, and density. The coil cannot physically exist with these dimensions.`);return}let f=Math.sqrt(o);if(!isFinite(f)||f<=0){p(`Calculation produced an invalid result. Check your inputs.`);return}m(),c.update({id:f});let h=s(`resultCard`);h.classList.remove(`hidden`),h.classList.remove(`result-fade-in`),h.offsetWidth,h.classList.add(`result-fade-in`);let g=s(`resultValue`);g.textContent=`${f.toFixed(1)} mm`,g.classList.remove(`result-updated`),g.offsetWidth,g.classList.add(`result-updated`),s(`resultDetails`).innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">OD: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(f/25.4).toFixed(1)} inches</p><p class="text-text-muted">Nearest std: ${f<456?`405`:f<559?`508`:`610`} mm</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;let _={calculatorName:`Coil ID Calculator`,calculatorSlug:`coil-id-calculator`,inputs:[{label:`Coil Weight`,value:`${r} kg`},{label:`Outer Diameter (OD)`,value:`${i} mm`},{label:`Strip Width`,value:`${a} mm`},{label:`Material`,value:l.getName()},{label:`Density`,value:`${e} kg/m³`}],results:[{label:`Inner Diameter (ID)`,value:`${f.toFixed(1)} mm`},{label:`Inches`,value:`${(f/25.4).toFixed(1)} in`},{label:`Nearest Standard`,value:`${f<456?`405`:f<559?`508`:`610`} mm`}],formula:`ID = √(OD² − (4 × Weight) ÷ (π × Width × Density))`};s(`copyBtn`).addEventListener(`click`,()=>n(_)),s(`pdfBtn`).addEventListener(`click`,()=>t(_)),setTimeout(()=>h.scrollIntoView({behavior:`smooth`,block:`nearest`}),50)}var g=a({container:s(`calcBtn`).parentElement,calcBtn:s(`calcBtn`)});function _(){g.update(i(d(`weight`),d(`od`),d(`width`),u()))}s(`calcBtn`).addEventListener(`click`,h),[`weight`,`od`,`width`].forEach(e=>s(e).addEventListener(`input`,()=>{f(),_()}));