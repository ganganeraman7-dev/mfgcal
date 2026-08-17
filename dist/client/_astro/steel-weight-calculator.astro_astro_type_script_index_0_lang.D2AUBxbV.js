globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.DnPWImCA.js";import{n as t,r as n}from"./result-actions._O7QkYLk.js";var r={mm:.001,cm:.01,m:1,inch:.0254,ft:.3048},i={kg:1,g:1e3,lb:2.20462,ton:.001},a={"mm³":1e9,"cm³":1e6,"m³":1,"in³":61023.7},o={"kg/m³":1,"g/cm³":1e3,"lb/in³":27679.9},s=[{name:`Flat Products`,shapes:[{id:`plate`,label:`Plate`,icon:`▬`},{id:`sheet`,label:`Sheet`,icon:`▭`},{id:`flat-bar`,label:`Flat Bar`,icon:`▬`}]},{name:`Bar Products`,shapes:[{id:`round-bar`,label:`Round Bar`,icon:`●`},{id:`square-bar`,label:`Square Bar`,icon:`■`},{id:`hex-bar`,label:`Hex Bar`,icon:`⬡`}]},{name:`Tubular Products`,shapes:[{id:`pipe`,label:`Pipe`,icon:`◎`},{id:`round-tube`,label:`Round Tube`,icon:`◎`},{id:`square-tube`,label:`Square Tube`,icon:`▣`},{id:`rect-tube`,label:`Rect Tube`,icon:`▣`}]},{name:`Structural Products`,shapes:[{id:`equal-angle`,label:`Equal Angle`,icon:`∟`},{id:`unequal-angle`,label:`Unequal Angle`,icon:`∟`},{id:`channel`,label:`Channel`,icon:`ᑕ`},{id:`i-beam`,label:`I Beam`,icon:`Ꮋ`},{id:`t-beam`,label:`T Beam`,icon:`⊤`}]}],c={plate:[{id:`length`,label:`Length`,placeholder:`e.g. 2500`,defaultUnit:`mm`},{id:`width`,label:`Width`,placeholder:`e.g. 1250`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 3`,defaultUnit:`mm`}],sheet:[{id:`length`,label:`Length`,placeholder:`e.g. 2500`,defaultUnit:`mm`},{id:`width`,label:`Width`,placeholder:`e.g. 1250`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 1.2`,defaultUnit:`mm`}],"flat-bar":[{id:`width`,label:`Width`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"round-bar":[{id:`diameter`,label:`Diameter`,placeholder:`e.g. 25`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"square-bar":[{id:`side`,label:`Side Length`,placeholder:`e.g. 20`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"hex-bar":[{id:`af`,label:`Across Flats`,placeholder:`e.g. 25`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],pipe:[{id:`od`,label:`Outer Diameter`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 3`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"round-tube":[{id:`od`,label:`Outer Diameter`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"square-tube":[{id:`width`,label:`Width`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`height`,label:`Height`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"rect-tube":[{id:`width`,label:`Width`,placeholder:`e.g. 60`,defaultUnit:`mm`},{id:`height`,label:`Height`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"equal-angle":[{id:`leg`,label:`Leg Size`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 5`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"unequal-angle":[{id:`legA`,label:`Leg A`,placeholder:`e.g. 75`,defaultUnit:`mm`},{id:`legB`,label:`Leg B`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],channel:[{id:`webH`,label:`Web Height`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 5`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"i-beam":[{id:`height`,label:`Overall Height`,placeholder:`e.g. 200`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`webT`,label:`Web Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`flangeT`,label:`Flange Thickness`,placeholder:`e.g. 10`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"t-beam":[{id:`height`,label:`Overall Height`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`webT`,label:`Web Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`flangeT`,label:`Flange Thickness`,placeholder:`e.g. 10`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}]};function l(e,t){switch(e){case`plate`:case`sheet`:return t.length*t.width*t.thickness;case`flat-bar`:return t.width*t.thickness*t.length;case`round-bar`:return Math.PI/4*t.diameter**2*t.length;case`square-bar`:return t.side**2*t.length;case`hex-bar`:return Math.sqrt(3)/2*t.af**2*t.length;case`pipe`:case`round-tube`:{let e=t.od-2*t.wt;return Math.PI/4*(t.od**2-e**2)*t.length}case`square-tube`:case`rect-tube`:return(t.width*t.height-(t.width-2*t.wt)*(t.height-2*t.wt))*t.length;case`equal-angle`:return(2*t.leg-t.thickness)*t.thickness*t.length;case`unequal-angle`:return(t.legA+t.legB-t.thickness)*t.thickness*t.length;case`channel`:return(t.webH*t.thickness+2*(t.flangeW-t.thickness)*t.thickness)*t.length;case`i-beam`:return(2*t.flangeW*t.flangeT+(t.height-2*t.flangeT)*t.webT)*t.length;case`t-beam`:return(t.flangeW*t.flangeT+(t.height-t.flangeT)*t.webT)*t.length}return 0}function u(e,t){for(let[e,n]of Object.entries(t))if(n<=0)return`${e} must be greater than zero`;return(e===`pipe`||e===`round-tube`)&&t.wt>=t.od/2?`Wall thickness must be less than half the outer diameter`:(e===`square-tube`||e===`rect-tube`)&&(t.wt>=t.width/2||t.wt>=t.height/2)?`Wall thickness must be less than half the smallest side`:e===`i-beam`&&t.flangeT*2>=t.height?`Flange thickness × 2 must be less than overall height`:e===`t-beam`&&t.flangeT>=t.height?`Flange thickness must be less than overall height`:null}var d=`plate`,f=7850,p=`CRCA`,m=!1,h=7850,g=`kg/m³`,_=`kg`,v=`mm³`,y=!1,b=document.getElementById(`app`);function x(){b.innerHTML=`
        <div class="grid lg:grid-cols-[1fr_340px] gap-6">
          <!-- Left: Inputs -->
          <div class="space-y-6">
            <!-- Shape Selector -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Select Shape</h2>
              <div class="space-y-3">
                ${s.map(e=>`
                  <div>
                    <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1.5">${e.name}</p>
                    <div class="flex flex-wrap gap-2">
                      ${e.shapes.map(e=>`
                        <button data-shape="${e.id}" class="shape-btn px-3 py-2 text-sm rounded-lg border transition-colors ${d===e.id?`bg-primary/10 border-primary text-primary font-medium`:`border-border hover:border-border-hover hover:bg-surface-elevated`}" aria-label="Select ${e.label}">
                          <span class="mr-1">${e.icon}</span>${e.label}
                        </button>
                      `).join(``)}
                    </div>
                  </div>
                `).join(``)}
              </div>
            </div>

            <!-- Material -->
            <div id="materialSection" class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Material</h2>
              <div id="materialContainer"></div>
              <!-- Custom Density Toggle -->
              <label class="flex items-center gap-2 mt-4 cursor-pointer text-sm">
                <input type="checkbox" id="customDensityToggle" class="w-4 h-4 accent-primary" ${m?`checked`:``} />
                <span>Use Custom Density</span>
              </label>
              <div id="customDensityFields" class="${m?``:`hidden`} mt-3 flex gap-2">
                <input id="customDensityVal" type="number" value="${h}" class="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary text-sm" placeholder="Density" />
                <select id="customDensityUnitSel" class="bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                  ${[`kg/m³`,`g/cm³`,`lb/in³`].map(e=>`<option value="${e}" ${g===e?`selected`:``}>${e}</option>`).join(``)}
                </select>
              </div>
            </div>

            <!-- Dimensions -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <div class="flex items-center justify-between mb-3">
                <h2 class="heading-2-workspace">Dimensions</h2>
                <label class="flex items-center gap-1.5 cursor-pointer text-xs text-text-muted">
                  <input type="checkbox" id="mixedUnitsToggle" class="w-3.5 h-3.5 accent-primary" ${y?`checked`:``} />
                  <span>Allow Mixed Units</span>
                </label>
              </div>
              <div id="mixedUnitsWarning" class="${y?``:`hidden`} mb-3 px-3 py-2 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning">⚠ Using multiple units can increase the risk of input errors.</div>
              <div class="space-y-3" id="dimensionFields">
                ${c[d].map(e=>`
                  <div>
                    <label for="dim-${e.id}" class="text-sm text-text-muted mb-1 block">${e.label}</label>
                    <div class="flex gap-2">
                      <input type="number" id="dim-${e.id}" data-field="${e.id}" class="dim-input flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="${e.placeholder}" min="0" step="any" />
                      <select data-field-unit="${e.id}" class="dim-unit bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                        ${[`mm`,`cm`,`m`,`inch`,`ft`].map(t=>`<option value="${t}" ${e.defaultUnit===t?`selected`:``}>${t}</option>`).join(``)}
                      </select>
                    </div>
                  </div>
                `).join(``)}
              </div>
              <div id="validationMsg" class="mt-3 text-sm text-danger hidden"></div>

              <!-- Quantity -->
              <div class="mt-4 pt-4 border-t border-border">
                <label for="quantity" class="text-sm text-text-muted mb-1 block">Quantity</label>
                <input type="number" id="quantity" value="1" min="1" step="1" class="w-32 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                <p class="text-xs text-text-muted mt-1.5">Total Weight = Unit Weight × Quantity</p>
              </div>
            </div>

            <!-- Calculate Button -->
            <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate Weight</button>

            <!-- Reset -->
            <button id="resetBtn" class="text-sm text-text-muted hover:text-primary transition-colors underline underline-offset-2">Reset Calculator</button>
          </div>

          <!-- Right: Results (Sticky) -->
          <div class="lg:self-start lg:sticky lg:top-20">
            <div id="resultsCard" class="bg-surface-card border border-border rounded-xl p-5 space-y-4">
              <h2 class="heading-2-workspace">Results</h2>

              <!-- Weight Unit -->
              <div class="flex items-center gap-2 text-sm">
                <span class="text-text-muted">Weight unit:</span>
                <select id="weightUnitSel" class="bg-surface border border-border rounded-lg px-2 py-1 text-sm text-text focus:outline-none focus:border-primary">
                  ${[`kg`,`g`,`lb`,`ton`].map(e=>`<option value="${e}" ${_===e?`selected`:``}>${e}</option>`).join(``)}
                </select>
              </div>

              <!-- Weight per Piece (shown when qty > 1) -->
              <div id="perPieceBlock" class="hidden bg-surface rounded-lg p-3 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Weight per Piece</p>
                <p id="perPieceWeight" class="text-lg font-semibold mt-0.5">—</p>
              </div>

              <!-- Quantity display (shown when qty > 1) -->
              <div id="qtyDisplayBlock" class="hidden bg-surface rounded-lg p-3 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Quantity</p>
                <p id="qtyDisplay" class="text-lg font-semibold mt-0.5">—</p>
              </div>

              <!-- Total Weight -->
              <div class="bg-surface rounded-lg p-4 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Total Weight</p>
                <p id="totalWeight" class="text-3xl font-bold text-primary mt-1">—</p>
              </div>

              <!-- Unit Weight -->
              <div class="bg-surface rounded-lg p-3 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Unit Weight (per m)</p>
                <p id="unitWeight" class="text-lg font-semibold mt-0.5">—</p>
              </div>

              <!-- Volume -->
              <div class="bg-surface rounded-lg p-3 border border-border">
                <div class="flex items-center justify-between">
                  <p class="text-xs text-text-muted uppercase tracking-wide">Volume</p>
                  <select id="volumeUnitSel" class="bg-surface border border-border rounded px-1.5 py-0.5 text-xs text-text focus:outline-none focus:border-primary">
                    ${[`mm³`,`cm³`,`m³`,`in³`].map(e=>`<option value="${e}" ${v===e?`selected`:``}>${e}</option>`).join(``)}
                  </select>
                </div>
                <p id="volumeResult" class="text-lg font-semibold mt-0.5">—</p>
              </div>

              <!-- Density Used -->
              <div class="bg-surface rounded-lg p-3 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Density Used</p>
                <p id="densityUsed" class="text-sm font-medium mt-0.5">—</p>
              </div>

              <!-- Material Name -->
              <div class="bg-surface rounded-lg p-3 border border-border">
                <p class="text-xs text-text-muted uppercase tracking-wide">Material</p>
                <p id="materialResult" class="text-sm font-medium mt-0.5">—</p>
              </div>

              <!-- Actions -->
              <div class="flex gap-3">
                <button id="copyBtn" class="flex-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <span id="copyBtnText">Copy Results</span>
                </button>
                <button id="pdfBtn" class="flex-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  <span id="pdfBtnText">Download PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `,e({container:document.getElementById(`materialContainer`),onSelect:(e,t)=>{f=e,p=t,w()}}),S()}function S(){b.querySelectorAll(`.shape-btn`).forEach(e=>{e.addEventListener(`click`,()=>{d=e.dataset.shape,x(),document.getElementById(`materialSection`)?.scrollIntoView({behavior:`smooth`,block:`start`});let t=b.querySelector(`.dim-input`);t&&setTimeout(()=>t.focus(),300)})}),b.querySelectorAll(`.dim-input`).forEach(e=>{e.addEventListener(`input`,w)}),b.querySelectorAll(`.dim-unit`).forEach(e=>{e.addEventListener(`change`,e=>{let t=e.target,n=t.value;if(!y){let e=b.querySelectorAll(`.dim-unit`),i=b.querySelectorAll(`.dim-input`);e.forEach((e,a)=>{let o=e.value;if(e===t)return;let s=i[a],c=(parseFloat(s.value)||0)*r[o]/r[n];s.value=parseFloat(c.toPrecision(6)).toString(),e.value=n})}w()})}),document.getElementById(`mixedUnitsToggle`).addEventListener(`change`,e=>{y=e.target.checked,document.getElementById(`mixedUnitsWarning`).classList.toggle(`hidden`,!y)}),document.getElementById(`customDensityToggle`).addEventListener(`change`,e=>{m=e.target.checked,document.getElementById(`customDensityFields`).classList.toggle(`hidden`,!m),w()}),document.getElementById(`customDensityVal`).addEventListener(`input`,e=>{h=parseFloat(e.target.value)||0,w()}),document.getElementById(`customDensityUnitSel`).addEventListener(`change`,e=>{g=e.target.value,w()}),document.getElementById(`weightUnitSel`).addEventListener(`change`,e=>{_=e.target.value,document.getElementById(`totalWeight`).textContent!==`—`&&C()}),document.getElementById(`volumeUnitSel`).addEventListener(`change`,e=>{v=e.target.value,document.getElementById(`totalWeight`).textContent!==`—`&&C()}),document.getElementById(`quantity`).addEventListener(`input`,w),document.getElementById(`calcBtn`).addEventListener(`click`,()=>{C();let e=document.getElementById(`resultsCard`);if(document.getElementById(`totalWeight`).textContent===`—`)return;document.getElementById(`mobileStickyBar`).classList.remove(`hidden`);let t=e.getBoundingClientRect();t.top>=0&&t.bottom<=window.innerHeight||setTimeout(()=>e.scrollIntoView({behavior:`smooth`,block:`center`}),50),setTimeout(()=>{e.querySelectorAll(`.text-3xl, .text-lg.font-semibold`).forEach(e=>{e.classList.remove(`result-updated`),e.offsetWidth,e.classList.add(`result-updated`)})},100)}),document.getElementById(`resetBtn`).addEventListener(`click`,()=>{d=`plate`,m=!1,h=7850,g=`kg/m³`,_=`kg`,v=`mm³`,y=!1,document.getElementById(`mobileStickyBar`).classList.add(`hidden`),x()}),document.getElementById(`copyBtn`).addEventListener(`click`,D),document.getElementById(`pdfBtn`).addEventListener(`click`,O)}function C(){let e=c[d],t={},n=!1;for(let i of e){let e=b.querySelector(`[data-field="${i.id}"]`),a=b.querySelector(`[data-field-unit="${i.id}"]`);if(e.value===``){n=!0;continue}let o=parseFloat(e.value)||0,s=a.value;t[i.id]=o*r[s]}let s=document.getElementById(`validationMsg`);if(n){s.classList.add(`hidden`),T(`—`,`—`,`—`,`—`,`—`);return}let y=u(d,t);if(y){s.textContent=y,s.classList.remove(`hidden`),T(`—`,`—`,`—`,`—`,`—`);return}s.classList.add(`hidden`);let x,S;if(m?(x=h*o[g],S=`${h} ${g}`):(x=f,S=`${f.toLocaleString()} kg/m³`),x<=0){T(`—`,`—`,`—`,`—`,`—`);return}let C=l(d,t),w=Math.max(1,parseInt(document.getElementById(`quantity`).value)||1),D=C*x*w,O=C*x,k=e.find(e=>e.id===`length`),A=`—`;if(k){let e=b.querySelector(`[data-field="length"]`),t=b.querySelector(`[data-field-unit="length"]`).value,n=(parseFloat(e.value)||0)*r[t];n>0&&(A=`${E(C*x/n*i[_])} ${_}/m`)}let j=D*i[_],M=C*w*a[v],N=O*i[_],P=document.getElementById(`perPieceBlock`),F=document.getElementById(`qtyDisplayBlock`);w>1?(P.classList.remove(`hidden`),F.classList.remove(`hidden`),document.getElementById(`perPieceWeight`).textContent=`${E(N)} ${_}`,document.getElementById(`qtyDisplay`).textContent=String(w)):(P.classList.add(`hidden`),F.classList.add(`hidden`)),T(`${E(j)} ${_}`,A,`${E(M)} ${v}`,S,m?`Custom`:p)}function w(){T(`—`,`—`,`—`,`—`,`—`),document.getElementById(`mobileStickyBar`).classList.add(`hidden`);let e=document.getElementById(`perPieceBlock`),t=document.getElementById(`qtyDisplayBlock`);e&&e.classList.add(`hidden`),t&&t.classList.add(`hidden`)}function T(e,t,n,r,i){document.getElementById(`totalWeight`).textContent=e,document.getElementById(`unitWeight`).textContent=t,document.getElementById(`volumeResult`).textContent=n,document.getElementById(`densityUsed`).textContent=r,document.getElementById(`materialResult`).textContent=i;let a=document.getElementById(`mobileStickyWeight`);a.textContent=e,a.classList.remove(`sticky-weight-updated`),a.offsetWidth,a.classList.add(`sticky-weight-updated`)}function E(e){return e===0?`0`:Math.abs(e)>=1e3?e.toLocaleString(void 0,{maximumFractionDigits:2}):Math.abs(e)>=1?e.toFixed(2):Math.abs(e)>=.001?e.toFixed(4):e.toExponential(3)}function D(){if(document.getElementById(`totalWeight`).textContent===`—`)return;let e=s.flatMap(e=>e.shapes).find(e=>e.id===d),n=c[d];t({calculatorName:`Steel Weight Calculator`,calculatorSlug:`steel-weight-calculator`,inputs:[{label:`Material`,value:document.getElementById(`materialResult`).textContent},{label:`Shape`,value:e.label},...n.map(e=>{let t=b.querySelector(`[data-field="${e.id}"]`),n=b.querySelector(`[data-field-unit="${e.id}"]`).value;return{label:e.label,value:`${t.value} ${n}`}})],results:[{label:`Weight`,value:document.getElementById(`totalWeight`).textContent},{label:`Unit Weight`,value:document.getElementById(`unitWeight`).textContent},{label:`Volume`,value:document.getElementById(`volumeResult`).textContent},{label:`Density`,value:document.getElementById(`densityUsed`).textContent}]})}function O(){if(document.getElementById(`totalWeight`).textContent===`—`)return;let e=s.flatMap(e=>e.shapes).find(e=>e.id===d),t=c[d];n({calculatorName:`Steel Weight Calculator`,calculatorSlug:`steel-weight-calculator`,inputs:[{label:`Material`,value:document.getElementById(`materialResult`).textContent},{label:`Shape`,value:e.label},...t.map(e=>{let t=b.querySelector(`[data-field="${e.id}"]`),n=b.querySelector(`[data-field-unit="${e.id}"]`).value;return{label:e.label,value:`${t.value} ${n}`}})],results:[{label:`Weight`,value:document.getElementById(`totalWeight`).textContent},{label:`Unit Weight`,value:document.getElementById(`unitWeight`).textContent},{label:`Volume`,value:document.getElementById(`volumeResult`).textContent},{label:`Density`,value:document.getElementById(`densityUsed`).textContent}],formula:`Weight = Volume × Density`})}document.getElementById(`mobileStickyBar`).addEventListener(`click`,()=>{document.getElementById(`totalWeight`)?.scrollIntoView({behavior:`smooth`,block:`center`})}),x();