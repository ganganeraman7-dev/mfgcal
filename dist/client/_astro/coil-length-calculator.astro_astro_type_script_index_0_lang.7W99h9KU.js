globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.DnPWImCA.js";import{n as t,r as n}from"./result-actions._O7QkYLk.js";import{c as r,r as i,t as a}from"./coil-validation.BpKD4hVR.js";var o=document.getElementById(`app`);o.innerHTML=`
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
            <label for="thickness" class="block"><span class="text-sm text-text-muted">Thickness (mm)</span><input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" /></label>
            <label for="width" class="block"><span class="text-sm text-text-muted">Strip Width (mm)</span><input id="width" type="number" step="any" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" /></label>
          </div>
          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate Length</button>
          <div id="resultCard" class="hidden bg-surface-card border-2 border-primary rounded-xl p-6">
            <p class="text-sm text-text-muted uppercase tracking-wider mb-1">Coil Length</p>
            <p id="resultValue" class="text-4xl font-bold text-primary">—</p>
            <div id="resultDetails" class="mt-4 grid sm:grid-cols-2 gap-3 text-sm"></div>
          </div>
        </div>
      </div>
      <details class="bg-surface-card border border-border rounded-xl p-5 mb-8">
        <summary class="font-medium cursor-pointer list-none flex items-center justify-between"><span>Formula</span><span class="text-text-muted">▼</span></summary>
        <div class="mt-4 text-sm text-text-muted"><p><strong>Length (m) = Weight (kg) ÷ (Width (m) × Thickness (m) × Density (kg/m³))</strong></p><p class="mt-2">Enter width and thickness in mm—the calculator converts internally.</p></div>
      </details>`;var s=e=>document.getElementById(e),c=r({container:document.getElementById(`coilVis`),highlight:`none`}),l=e({container:document.getElementById(`matDropdown`),onSelect:(e,t)=>{c.update({material:t}),setTimeout(h,0)}});function u(){return l.getDensity()}function d(e){return parseFloat(s(e).value)||0}function f(){c.update({width:d(`width`),thickness:d(`thickness`)})}function p(){let e=u(),r=d(`weight`),i=d(`thickness`),a=d(`width`);if(!e||!r||!i||!a)return;let o=r/(a/1e3*i/1e3*e);if(!isFinite(o)||o<=0)return;let c=s(`resultCard`);c.classList.remove(`hidden`),c.classList.remove(`result-fade-in`),c.offsetWidth,c.classList.add(`result-fade-in`);let f=s(`resultValue`);f.textContent=`${o.toFixed(1)} m`,f.classList.remove(`result-updated`),f.offsetWidth,f.classList.add(`result-updated`),s(`resultDetails`).innerHTML=`<p class="text-text-muted">Weight: ${r} kg</p><p class="text-text-muted">Thickness: ${i} mm</p><p class="text-text-muted">Width: ${a} mm</p><p class="text-text-muted">Density: ${e} kg/m³</p><p class="text-text-muted">≈ ${(o/1e3).toFixed(3)} km</p><p class="text-text-muted">≈ ${(o*3.281).toFixed(0)} feet</p>
      <div class="col-span-full flex gap-3 mt-3 sm:col-span-2">
        <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
        <button id="pdfBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
      </div>`;let p={calculatorName:`Coil Length Calculator`,calculatorSlug:`coil-length-calculator`,inputs:[{label:`Coil Weight`,value:`${r} kg`},{label:`Strip Thickness`,value:`${i} mm`},{label:`Strip Width`,value:`${a} mm`},{label:`Material`,value:l.getName()},{label:`Density`,value:`${e} kg/m³`}],results:[{label:`Coil Length`,value:`${o.toFixed(1)} m`},{label:`Kilometers`,value:`${(o/1e3).toFixed(3)} km`},{label:`Feet`,value:`${(o*3.281).toFixed(0)} ft`}],formula:`Length = Weight ÷ (Width × Thickness × Density)`};s(`copyBtn`).addEventListener(`click`,()=>t(p)),s(`pdfBtn`).addEventListener(`click`,()=>n(p)),setTimeout(()=>c.scrollIntoView({behavior:`smooth`,block:`nearest`}),50)}var m=a({container:s(`calcBtn`).parentElement,calcBtn:s(`calcBtn`)});function h(){m.update(i(d(`weight`),d(`thickness`),d(`width`),u()))}s(`calcBtn`).addEventListener(`click`,p),[`weight`,`thickness`,`width`].forEach(e=>s(e).addEventListener(`input`,()=>{f(),h()}));