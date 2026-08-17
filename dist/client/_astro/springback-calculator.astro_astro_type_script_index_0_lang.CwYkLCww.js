globalThis.process??={},globalThis.process.env??={};import{t as e}from"./materials.C6vv50jK.js";import{a as t,i as n,t as r}from"./result-actions._O7QkYLk.js";function i(e,t){return t===`inch`?e*25.4:e}function a(e,t){return t===`inch`?e/25.4:e}function o(e,t){return t===`GPa`?e*1e3:e}function s(e){return e.thickness<=0?{field:`thickness`,message:`Material thickness must be greater than 0`}:e.initialRadius<=0?{field:`initialRadius`,message:`Initial bend radius must be greater than 0`}:e.initialAngle<=0||e.initialAngle>=180?{field:`initialAngle`,message:`Initial/forming bend angle must be between 0° and 180° (exclusive)`}:e.yieldStrength<=0?{field:`yieldStrength`,message:`Yield strength must be greater than 0`}:e.youngsModulus<=0?{field:`youngsModulus`,message:`Young's modulus must be greater than 0`}:null}function c(e){return e.thickness<=0?{field:`thickness`,message:`Material thickness must be greater than 0`}:e.initialRadius<=0?{field:`initialRadius`,message:`Initial bend radius must be greater than 0`}:e.targetFinalAngle<=0||e.targetFinalAngle>=180?{field:`targetFinalAngle`,message:`Target final bend angle must be between 0° and 180° (exclusive)`}:e.yieldStrength<=0?{field:`yieldStrength`,message:`Yield strength must be greater than 0`}:e.youngsModulus<=0?{field:`youngsModulus`,message:`Young's modulus must be greater than 0`}:null}function l(e){return e.formingAngle<=0||e.formingAngle>=180?{field:`formingAngle`,message:`Forming/tool angle must be between 0° and 180° (exclusive)`}:e.measuredFinalAngle<=0||e.measuredFinalAngle>=180?{field:`measuredFinalAngle`,message:`Measured final angle must be between 0° and 180° (exclusive)`}:null}function u(e,t,n,r){return e*t/(n*r)}function d(e){return 4*e**3-3*e+1}function f(e){let t=[];return e>=1?t.push({type:`model_validity`,message:`The Gardiner parameter x ≥ 1. The analytical model is not valid for this material/geometry combination. The material may not yield under these conditions, or the radius/thickness ratio is outside the model domain.`}):e>.5&&t.push({type:`model_validity`,message:`The Gardiner parameter x > 0.5. The analytical model may produce less reliable results at this level. Treat the estimate with additional caution and validate with a test bend.`}),t}function p(e){let{thickness:t,initialRadius:n,initialAngle:r,yieldStrength:i,youngsModulus:a}=e,o=u(n,i,a,t),s=f(o),c=d(o),l=n/c,p=r*c;return{x:o,springbackFactor:c,finalRadius:l,finalAngle:p,springbackAngle:r-p,radiusRecovery:l-n,warnings:s}}function m(e){let{thickness:t,initialRadius:n,targetFinalAngle:r,yieldStrength:i,youngsModulus:a}=e,o=u(n,i,a,t),s=f(o),c=d(o),l=r/c;return{x:o,springbackFactor:c,estimatedSpringback:l-r,recommendedFormingAngle:l,finalRadius:n/c,warnings:s}}function h(e){let{formingAngle:t,measuredFinalAngle:n}=e;return{observedSpringback:t-n,observedKs:n/t,suggestedFormingAngle:t}}function g(e,t){return t<=0||t>1?e:e/t}function _(e,t){return t===`inch`?e.toFixed(4):e>=100?e.toFixed(2):e.toFixed(3)}function v(e){return Math.abs(e)<.01?e.toFixed(4):Math.abs(e)<.1||Math.abs(e)<1?e.toFixed(3):e.toFixed(2)}function y(e){return e.toFixed(6)}function b(e){return e.toFixed(6)}var x=`A`,S=``,C=`manual`,w=document.getElementById(`app`);function T(){w.innerHTML=`
        ${E()}
        ${D()}
        ${x===`A`?j():x===`B`?M():N()}
        <div id="resultContainer"></div>
      `,P()}function E(){return`<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        ${[{id:`A`,title:`Calculate Springback`,desc:`Estimate springback from material and geometry`},{id:`B`,title:`Calculate Bend Compensation`,desc:`Find the forming angle for a target final angle`},{id:`C`,title:`Check Measured Springback`,desc:`Determine springback from a test bend`}].map(e=>`
          <button data-mode="${e.id}" class="mode-card text-left p-4 rounded-xl border-2 transition-all ${x===e.id?`border-primary bg-primary/5`:`border-border hover:border-primary/50 hover:bg-surface-card`}">
            <p class="font-medium text-sm">${e.title}</p>
            <p class="text-xs text-text-muted mt-1">${e.desc}</p>
          </button>
        `).join(``)}
      </div>`}function D(){return`<div class="text-xs text-text-muted bg-surface-card border border-border rounded-lg px-3 py-2 mb-4">
        <strong>Angle convention:</strong> This calculator uses the included angle between the two formed sheet legs. A 90° bend means the legs form a right angle. Do not mix this with complementary tool angles used by some press-brake controls.
      </div>`}function O(){return`<div class="space-y-3">
        <label class="block text-sm font-medium">Material</label>
        <select id="materialSelect" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary">
          ${e.map(e=>`
            <optgroup label="${e.group}">
              ${e.items.map(t=>`<option value="${t.name}" data-sy="${t.yieldStrength||``}" data-e="${t.youngsModulus||``}" data-group="${e.group}" ${t.name===S?`selected`:``}>${t.name}</option>`).join(``)}
            </optgroup>
          `).join(``)}
        </select>
        <div id="materialSourceBadge" class="text-xs text-text-muted"></div>
      </div>`}function k(){return`<div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
        <div>
          <label for="yieldStrength" class="block text-sm font-medium mb-1">Yield Strength (Sy)</label>
          <div class="flex gap-2">
            <input id="yieldStrength" type="number" step="any" min="0" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 250" />
            <span class="flex items-center text-sm text-text-muted px-2">MPa</span>
          </div>
        </div>
        <div>
          <label for="youngsModulus" class="block text-sm font-medium mb-1">Young's Modulus (E)</label>
          <div class="flex gap-2">
            <input id="youngsModulus" type="number" step="any" min="0" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 210" />
            <select id="modulusUnit" class="bg-surface border border-border rounded-lg px-2 py-2.5 text-sm focus:outline-none focus:border-primary">
              <option value="GPa" selected>GPa</option>
              <option value="MPa">MPa</option>
            </select>
          </div>
        </div>
      </div>`}function A(e,t){return`<div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
        <div>
          <label for="thickness" class="block text-sm font-medium mb-1">Material Thickness</label>
          <div class="flex gap-2">
            <input id="thickness" type="number" step="any" min="0" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 1.5" />
            <select id="lengthUnit" class="bg-surface border border-border rounded-lg px-2 py-2.5 text-sm focus:outline-none focus:border-primary">
              <option value="mm" selected>mm</option>
              <option value="inch">inch</option>
            </select>
          </div>
        </div>
        <div>
          <label for="initialRadius" class="block text-sm font-medium mb-1">Initial Inside Bend Radius</label>
          <div class="flex gap-2">
            <input id="initialRadius" type="number" step="any" min="0" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 3.0" />
            <span id="radiusUnitLabel" class="flex items-center text-sm text-text-muted px-2">mm</span>
          </div>
          <p class="text-xs text-text-muted mt-1">Inside radius while the part is in the formed condition</p>
        </div>
      </div>
      <div class="mt-3">
        <label for="angle" class="block text-sm font-medium mb-1">${e}</label>
        <div class="flex gap-2 max-w-xs">
          <input id="angle" type="number" step="any" min="0" max="179.99" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="${t}" />
          <span class="flex items-center text-sm text-text-muted px-2">°</span>
        </div>
        <p class="text-xs text-text-muted mt-1">Included angle between the two formed sheet legs</p>
      </div>`}function j(){return`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-6 space-y-4">
        <h2 class="font-semibold text-lg">Calculate Springback</h2>
        <p class="text-sm text-text-muted">Estimate analytical springback from material properties and bend geometry.</p>
        ${O()}
        ${k()}
        ${A(`Initial / Forming Bend Angle`,`e.g. 92`)}
        <button id="calcBtn" class="w-full sm:w-auto px-6 py-3 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors mt-4 cursor-pointer">Calculate Springback</button>
        <div id="errorMsg" class="hidden text-sm text-red-500 mt-2"></div>
      </div>`}function M(){return`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-6 space-y-4">
        <h2 class="font-semibold text-lg">Calculate Bend Compensation</h2>
        <p class="text-sm text-text-muted">Find the required forming/overbend angle to achieve a target final bend angle.</p>
        ${O()}
        ${k()}
        ${A(`Target Final Bend Angle`,`e.g. 90`)}
        <button id="calcBtn" class="w-full sm:w-auto px-6 py-3 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors mt-4 cursor-pointer">Calculate Compensation</button>
        <div id="errorMsg" class="hidden text-sm text-red-500 mt-2"></div>
      </div>`}function N(){return`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-6 space-y-4">
        <h2 class="font-semibold text-lg">Check Measured Springback</h2>
        <p class="text-sm text-text-muted">Determine actual springback from a production test bend measurement.</p>
        <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
          <div>
            <label for="formingAngle" class="block text-sm font-medium mb-1">Forming / Tool Angle</label>
            <div class="flex gap-2">
              <input id="formingAngle" type="number" step="any" min="0" max="179.99" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 92" />
              <span class="flex items-center text-sm text-text-muted px-2">°</span>
            </div>
            <p class="text-xs text-text-muted mt-1">Angle while material was held in the die/tool</p>
          </div>
          <div>
            <label for="measuredAngle" class="block text-sm font-medium mb-1">Measured Final Bend Angle</label>
            <div class="flex gap-2">
              <input id="measuredAngle" type="number" step="any" min="0" max="179.99" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 90" />
              <span class="flex items-center text-sm text-text-muted px-2">°</span>
            </div>
            <p class="text-xs text-text-muted mt-1">Angle measured on the bent part after release</p>
          </div>
        </div>
        <div>
          <label for="targetAngleC" class="block text-sm font-medium mb-1">Target Angle for Next Bend (optional)</label>
          <div class="flex gap-2 max-w-xs">
            <input id="targetAngleC" type="number" step="any" min="0" max="179.99" class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-primary" placeholder="e.g. 90" />
            <span class="flex items-center text-sm text-text-muted px-2">°</span>
          </div>
          <p class="text-xs text-text-muted mt-1">If specified, calculates the recommended forming angle using observed Ks</p>
        </div>
        <button id="calcBtn" class="w-full sm:w-auto px-6 py-3 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors mt-4 cursor-pointer">Check Springback</button>
        <div id="errorMsg" class="hidden text-sm text-red-500 mt-2"></div>
      </div>`}function P(){document.querySelectorAll(`.mode-card`).forEach(e=>{e.addEventListener(`click`,()=>{x=e.dataset.mode,T()})});let e=document.getElementById(`materialSelect`);if(e){e.addEventListener(`change`,()=>{let t=e.selectedOptions[0],n=t.dataset.sy||``,r=t.dataset.e||``,i=n?parseFloat(n):0,a=r?parseFloat(r):0;S=t.value;let o=document.getElementById(`yieldStrength`),s=document.getElementById(`youngsModulus`),c=document.getElementById(`modulusUnit`),l=document.getElementById(`materialSourceBadge`);i>0&&a>0?(o.value=String(i),s.value=String(a/1e3),c.value=`GPa`,C=`library`,l.innerHTML=`<span class="text-green-500">✓ From MfgCal Material Library</span> · <button type="button" id="overrideBtn" class="underline hover:text-primary transition-colors">Use custom values</button>`):i>0&&a===0?(o.value=String(i),s.value=``,C=`manual`,l.innerHTML=`<span class="text-yellow-500">⚠ Young's Modulus not available for this material — enter manually</span>`):i===0&&a>0?(o.value=``,s.value=String(a/1e3),c.value=`GPa`,C=`manual`,l.innerHTML=`<span class="text-yellow-500">⚠ Yield Strength not available for this material — enter manually</span>`):(o.value=``,s.value=``,C=`manual`,l.innerHTML=`Manual input — enter Yield Strength and Young's Modulus`),document.getElementById(`overrideBtn`)?.addEventListener(`click`,()=>{C=`manual`,l.innerHTML=`<span class="text-text-muted">Manual override — using custom values for this calculation</span>`})}),e.dispatchEvent(new Event(`change`));let t=document.getElementById(`yieldStrength`),n=document.getElementById(`youngsModulus`),r=()=>{if(C===`library`){C=`manual`;let e=document.getElementById(`materialSourceBadge`);e&&(e.innerHTML=`<span class="text-text-muted">Manual override — using custom values for this calculation</span>`)}};t?.addEventListener(`input`,r),n?.addEventListener(`input`,r)}let t=document.getElementById(`lengthUnit`),n=document.getElementById(`radiusUnitLabel`);t&&n&&t.addEventListener(`change`,()=>{n.textContent=t.value}),document.getElementById(`calcBtn`)?.addEventListener(`click`,L)}function F(e){let t=document.getElementById(`errorMsg`);t.textContent=e,t.classList.remove(`hidden`)}function I(){let e=document.getElementById(`errorMsg`);e&&e.classList.add(`hidden`)}function L(){I(),x===`A`?R():x===`B`?z():B()}function R(){let e=document.getElementById(`lengthUnit`).value,r=document.getElementById(`modulusUnit`).value,c=parseFloat(document.getElementById(`thickness`).value),l=parseFloat(document.getElementById(`initialRadius`).value),u=parseFloat(document.getElementById(`angle`).value),d=parseFloat(document.getElementById(`yieldStrength`).value),f=parseFloat(document.getElementById(`youngsModulus`).value);if(isNaN(c)||isNaN(l)||isNaN(u)||isNaN(d)||isNaN(f)){F(`Please fill in all fields with valid numbers.`);return}let m=i(c,e),h=i(l,e),g=d,x=o(f,r),C=s({thickness:m,initialRadius:h,initialAngle:u,yieldStrength:g,youngsModulus:x});if(C){F(C.message);return}let w=p({thickness:m,initialRadius:h,initialAngle:u,yieldStrength:g,youngsModulus:x}),T=document.getElementById(`resultContainer`),E=a(w.finalRadius,e),D=a(w.radiusRecovery,e),O=``;w.warnings.length>0&&(O=`<div class="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 mb-4">
          <p class="text-sm text-yellow-600 dark:text-yellow-400 font-medium">⚠️ Analytical Model Limitation</p>
          ${w.warnings.map(e=>`<p class="text-sm text-yellow-600 dark:text-yellow-400 mt-1">${e.message}</p>`).join(``)}
        </div>`),T.innerHTML=`
        <div class="mt-6 bg-surface-card border border-border rounded-xl p-4 sm:p-6 result-fade-in">
          <h3 class="font-semibold text-lg mb-4">Results — Gardiner Analytical Springback Estimate</h3>
          ${O}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Final Inside Bend Radius</p>
              <p class="text-xl font-semibold mt-1">${_(E,e)} ${e}</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Springback Factor (Ks)</p>
              <p class="text-xl font-semibold mt-1">${y(w.springbackFactor)}</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Final Bend Angle</p>
              <p class="text-xl font-semibold mt-1">${v(w.finalAngle)}°</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Springback Angle</p>
              <p class="text-xl font-semibold mt-1">${v(w.springbackAngle)}°</p>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm text-text-muted mb-4">
            <div><span class="text-xs">Gardiner x:</span> <span class="font-mono">${b(w.x)}</span></div>
            <div><span class="text-xs">Radius Recovery:</span> <span class="font-mono">${_(D,e)} ${e}</span></div>
            <div><span class="text-xs">R/t Ratio:</span> <span class="font-mono">${(h/m).toFixed(2)}</span></div>
          </div>
          <details class="text-sm text-text-muted">
            <summary class="cursor-pointer hover:text-primary transition-colors font-medium">Input Summary</summary>
            <div class="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div>Material: ${S||`Custom`}</div>
              <div>Thickness: ${c} ${e}</div>
              <div>Initial Radius: ${l} ${e}</div>
              <div>Forming Angle: ${u}°</div>
              <div>Yield Strength: ${d} MPa</div>
              <div>Young's Modulus: ${f} ${r}</div>
            </div>
          </details>
          ${n()}
        </div>`,V(()=>({calculatorName:`Springback Calculator`,calculatorSlug:`springback-calculator`,inputs:[{label:`Mode`,value:`Calculate Springback`},{label:`Material`,value:S||`Custom`},{label:`Thickness`,value:`${c} ${e}`},{label:`Initial Radius`,value:`${l} ${e}`},{label:`Forming Angle`,value:`${u}°`},{label:`Yield Strength`,value:`${d} MPa`},{label:`Young's Modulus`,value:`${f} ${r}`}],results:[{label:`Final Bend Radius`,value:`${_(E,e)} ${e}`},{label:`Springback Factor (Ks)`,value:y(w.springbackFactor)},{label:`Final Bend Angle`,value:`${v(w.finalAngle)}°`},{label:`Springback Angle`,value:`${v(w.springbackAngle)}°`},{label:`Radius Recovery`,value:`${_(D,e)} ${e}`},{label:`Gardiner x`,value:b(w.x)}],formula:`x = (Ri × Sy) / (E × t) · Ks = 4x³ − 3x + 1 · θf = θi × Ks`})),t()}function z(){let e=document.getElementById(`lengthUnit`).value,r=document.getElementById(`modulusUnit`).value,s=parseFloat(document.getElementById(`thickness`).value),l=parseFloat(document.getElementById(`initialRadius`).value),u=parseFloat(document.getElementById(`angle`).value),d=parseFloat(document.getElementById(`yieldStrength`).value),f=parseFloat(document.getElementById(`youngsModulus`).value);if(isNaN(s)||isNaN(l)||isNaN(u)||isNaN(d)||isNaN(f)){F(`Please fill in all fields with valid numbers.`);return}let p=i(s,e),h=i(l,e),g=d,x=o(f,r),C=c({thickness:p,initialRadius:h,targetFinalAngle:u,yieldStrength:g,youngsModulus:x});if(C){F(C.message);return}let w=m({thickness:p,initialRadius:h,targetFinalAngle:u,yieldStrength:g,youngsModulus:x}),T=document.getElementById(`resultContainer`),E=a(w.finalRadius,e),D=``;w.warnings.length>0&&(D=`<div class="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 mb-4">
          <p class="text-sm text-yellow-600 dark:text-yellow-400 font-medium">⚠️ Analytical Model Limitation</p>
          ${w.warnings.map(e=>`<p class="text-sm text-yellow-600 dark:text-yellow-400 mt-1">${e.message}</p>`).join(``)}
        </div>`),T.innerHTML=`
        <div class="mt-6 bg-surface-card border border-border rounded-xl p-4 sm:p-6 result-fade-in">
          <h3 class="font-semibold text-lg mb-4">Results — Bend Compensation Estimate</h3>
          ${D}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Target Final Bend Angle</p>
              <p class="text-xl font-semibold mt-1">${v(u)}°</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Recommended Forming Angle</p>
              <p class="text-xl font-semibold mt-1 text-primary">${v(w.recommendedFormingAngle)}°</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Estimated Springback</p>
              <p class="text-xl font-semibold mt-1">${v(w.estimatedSpringback)}°</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Springback Factor (Ks)</p>
              <p class="text-xl font-semibold mt-1">${y(w.springbackFactor)}</p>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm text-text-muted mb-4">
            <div><span class="text-xs">Gardiner x:</span> <span class="font-mono">${b(w.x)}</span></div>
            <div><span class="text-xs">Final Radius:</span> <span class="font-mono">${_(E,e)} ${e}</span></div>
            <div><span class="text-xs">R/t Ratio:</span> <span class="font-mono">${(h/p).toFixed(2)}</span></div>
          </div>
          <p class="text-xs text-text-muted bg-surface border border-border rounded-lg p-2 mb-4">Estimated forming angle / overbend target. Actual machine programming may depend on the press-brake angle convention and control system.</p>
          <details class="text-sm text-text-muted">
            <summary class="cursor-pointer hover:text-primary transition-colors font-medium">Input Summary</summary>
            <div class="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div>Material: ${S||`Custom`}</div>
              <div>Thickness: ${s} ${e}</div>
              <div>Initial Radius: ${l} ${e}</div>
              <div>Target Angle: ${u}°</div>
              <div>Yield Strength: ${d} MPa</div>
              <div>Young's Modulus: ${f} ${r}</div>
            </div>
          </details>
          ${n()}
        </div>`,V(()=>({calculatorName:`Springback Calculator`,calculatorSlug:`springback-calculator`,inputs:[{label:`Mode`,value:`Bend Compensation`},{label:`Material`,value:S||`Custom`},{label:`Thickness`,value:`${s} ${e}`},{label:`Initial Radius`,value:`${l} ${e}`},{label:`Target Final Angle`,value:`${u}°`},{label:`Yield Strength`,value:`${d} MPa`},{label:`Young's Modulus`,value:`${f} ${r}`}],results:[{label:`Recommended Forming Angle`,value:`${v(w.recommendedFormingAngle)}°`},{label:`Estimated Springback`,value:`${v(w.estimatedSpringback)}°`},{label:`Springback Factor (Ks)`,value:y(w.springbackFactor)},{label:`Final Radius`,value:`${_(E,e)} ${e}`},{label:`Gardiner x`,value:b(w.x)}],formula:`Forming Angle = Target Angle / Ks · Ks = 4x³ − 3x + 1`})),t()}function B(){let e=parseFloat(document.getElementById(`formingAngle`).value),r=parseFloat(document.getElementById(`measuredAngle`).value),i=parseFloat(document.getElementById(`targetAngleC`)?.value||``);if(isNaN(e)||isNaN(r)){F(`Please enter both the forming angle and measured final angle.`);return}let a=l({formingAngle:e,measuredFinalAngle:r});if(a){F(a.message);return}let o=h({formingAngle:e,measuredFinalAngle:r}),s=``;if(!isNaN(i)&&i>0&&i<180){let e=g(i,o.observedKs);s=`
          <div class="bg-surface border border-border rounded-lg p-3 sm:col-span-2">
            <p class="text-xs text-text-muted">Suggested Forming Angle for ${v(i)}° Target</p>
            <p class="text-xl font-semibold mt-1 text-primary">${v(e)}°</p>
            <p class="text-xs text-text-muted mt-1">Based on observed Ks from this test bend</p>
          </div>`}let c=document.getElementById(`resultContainer`);c.innerHTML=`
        <div class="mt-6 bg-surface-card border border-border rounded-xl p-4 sm:p-6 result-fade-in">
          <h3 class="font-semibold text-lg mb-4">Results — Observed Production Springback</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Observed Springback Angle</p>
              <p class="text-xl font-semibold mt-1">${v(o.observedSpringback)}°</p>
            </div>
            <div class="bg-surface border border-border rounded-lg p-3">
              <p class="text-xs text-text-muted">Observed Springback Factor (Ks)</p>
              <p class="text-xl font-semibold mt-1">${y(o.observedKs)}</p>
            </div>
            ${s}
          </div>
          <div class="grid grid-cols-2 gap-3 text-sm text-text-muted mb-4">
            <div><span class="text-xs">Forming Angle:</span> <span class="font-mono">${e}°</span></div>
            <div><span class="text-xs">Measured Final:</span> <span class="font-mono">${r}°</span></div>
          </div>
          <p class="text-xs text-text-muted bg-surface border border-border rounded-lg p-2 mb-4">Measured springback from a test bend is often more useful for production compensation than a generic analytical estimate because actual material, tooling, and machine conditions affect springback. This observed correction applies to the same material lot, tooling, and machine conditions used in the test bend.</p>
          ${n()}
        </div>`;let u=!isNaN(i)&&i>0?[{label:`Target Angle`,value:`${i}°`},{label:`Suggested Forming Angle`,value:`${v(g(i,o.observedKs))}°`}]:[];V(()=>({calculatorName:`Springback Calculator`,calculatorSlug:`springback-calculator`,inputs:[{label:`Mode`,value:`Measured Springback`},{label:`Forming Angle`,value:`${e}°`},{label:`Measured Final Angle`,value:`${r}°`}],results:[{label:`Observed Springback`,value:`${v(o.observedSpringback)}°`},{label:`Observed Ks`,value:y(o.observedKs)},...u]})),t()}function V(e){r(e)}T();