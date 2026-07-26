globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.CtWpMxzz.js";import{n as t,t as n}from"./result-actions.BBm30DZH.js";var r={mm:.001,cm:.01,m:1,inch:.0254,ft:.3048},i={kg:1,g:.001,ton:1e3,lb:.453592},a={"Per Kg":1,"Per Ton":.001,"Per Gram":1e3,"Per Pound":2.20462},o=[{name:`Flat Products`,shapes:[{id:`plate`,label:`Plate`,icon:`▬`},{id:`sheet`,label:`Sheet`,icon:`▭`},{id:`flat-bar`,label:`Flat Bar`,icon:`▬`}]},{name:`Bar Products`,shapes:[{id:`round-bar`,label:`Round Bar`,icon:`●`},{id:`square-bar`,label:`Square Bar`,icon:`■`},{id:`hex-bar`,label:`Hex Bar`,icon:`⬡`}]},{name:`Tubular Products`,shapes:[{id:`pipe`,label:`Pipe`,icon:`◎`},{id:`round-tube`,label:`Round Tube`,icon:`◎`},{id:`square-tube`,label:`Square Tube`,icon:`▣`},{id:`rect-tube`,label:`Rect Tube`,icon:`▣`}]},{name:`Structural Products`,shapes:[{id:`equal-angle`,label:`Equal Angle`,icon:`∟`},{id:`unequal-angle`,label:`Unequal Angle`,icon:`∟`},{id:`channel`,label:`Channel`,icon:`ᑕ`},{id:`i-beam`,label:`I Beam`,icon:`Ꮋ`},{id:`t-beam`,label:`T Beam`,icon:`⊤`}]}],s={plate:[{id:`length`,label:`Length`,placeholder:`e.g. 2500`,defaultUnit:`mm`},{id:`width`,label:`Width`,placeholder:`e.g. 1250`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 3`,defaultUnit:`mm`}],sheet:[{id:`length`,label:`Length`,placeholder:`e.g. 2500`,defaultUnit:`mm`},{id:`width`,label:`Width`,placeholder:`e.g. 1250`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 1.2`,defaultUnit:`mm`}],"flat-bar":[{id:`width`,label:`Width`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"round-bar":[{id:`diameter`,label:`Diameter`,placeholder:`e.g. 25`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"square-bar":[{id:`side`,label:`Side Length`,placeholder:`e.g. 20`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"hex-bar":[{id:`af`,label:`Across Flats`,placeholder:`e.g. 25`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],pipe:[{id:`od`,label:`Outer Diameter`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 3`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 1000`,defaultUnit:`mm`}],"round-tube":[{id:`od`,label:`Outer Diameter`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"square-tube":[{id:`width`,label:`Width`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`height`,label:`Height`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"rect-tube":[{id:`width`,label:`Width`,placeholder:`e.g. 60`,defaultUnit:`mm`},{id:`height`,label:`Height`,placeholder:`e.g. 40`,defaultUnit:`mm`},{id:`wt`,label:`Wall Thickness`,placeholder:`e.g. 2`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"equal-angle":[{id:`leg`,label:`Leg Size`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 5`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"unequal-angle":[{id:`legA`,label:`Leg A`,placeholder:`e.g. 75`,defaultUnit:`mm`},{id:`legB`,label:`Leg B`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],channel:[{id:`webH`,label:`Web Height`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 50`,defaultUnit:`mm`},{id:`thickness`,label:`Thickness`,placeholder:`e.g. 5`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"i-beam":[{id:`height`,label:`Overall Height`,placeholder:`e.g. 200`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`webT`,label:`Web Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`flangeT`,label:`Flange Thickness`,placeholder:`e.g. 10`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}],"t-beam":[{id:`height`,label:`Overall Height`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`flangeW`,label:`Flange Width`,placeholder:`e.g. 100`,defaultUnit:`mm`},{id:`webT`,label:`Web Thickness`,placeholder:`e.g. 6`,defaultUnit:`mm`},{id:`flangeT`,label:`Flange Thickness`,placeholder:`e.g. 10`,defaultUnit:`mm`},{id:`length`,label:`Length`,placeholder:`e.g. 6000`,defaultUnit:`mm`}]};function c(e,t){switch(e){case`plate`:case`sheet`:return t.length*t.width*t.thickness;case`flat-bar`:return t.width*t.thickness*t.length;case`round-bar`:return Math.PI/4*t.diameter**2*t.length;case`square-bar`:return t.side**2*t.length;case`hex-bar`:return Math.sqrt(3)/2*t.af**2*t.length;case`pipe`:case`round-tube`:{let e=t.od-2*t.wt;return Math.PI/4*(t.od**2-e**2)*t.length}case`square-tube`:case`rect-tube`:return(t.width*t.height-(t.width-2*t.wt)*(t.height-2*t.wt))*t.length;case`equal-angle`:return(2*t.leg-t.thickness)*t.thickness*t.length;case`unequal-angle`:return(t.legA+t.legB-t.thickness)*t.thickness*t.length;case`channel`:return(t.webH*t.thickness+2*(t.flangeW-t.thickness)*t.thickness)*t.length;case`i-beam`:return(2*t.flangeW*t.flangeT+(t.height-2*t.flangeT)*t.webT)*t.length;case`t-beam`:return(t.flangeW*t.flangeT+(t.height-t.flangeT)*t.webT)*t.length}return 0}function l(e,t){for(let[e,n]of Object.entries(t))if(n<=0)return`${e} must be greater than zero`;return(e===`pipe`||e===`round-tube`)&&t.wt>=t.od/2?`Wall thickness must be less than half the outer diameter`:(e===`square-tube`||e===`rect-tube`)&&(t.wt>=t.width/2||t.wt>=t.height/2)?`Wall thickness must be less than half the smallest side`:e===`i-beam`&&t.flangeT*2>=t.height?`Flange thickness × 2 must be less than overall height`:e===`t-beam`&&t.flangeT>=t.height?`Flange thickness must be less than overall height`:null}var u=7850,d=`CRCA`,f=`direct`,p=`plate`,m=`percentage`,h=null,g=document.getElementById(`app`);function _(){g.innerHTML=`
        <div class="grid lg:grid-cols-[1fr_380px] gap-6">
          <div class="space-y-6">
            <!-- Material -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Material Selection</h2>
              <div id="materialContainer"></div>
              <div class="mt-3 flex items-center gap-2 text-sm text-text-muted">
                <span>Density:</span>
                <span id="densityDisplay" class="font-medium text-text">${u.toLocaleString()} kg/m³</span>
              </div>
            </div>

            <!-- Weight Input -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Weight Per Piece</h2>
              <div class="flex border border-border rounded-lg overflow-hidden mb-4">
                <button id="tabDirect" class="flex-1 py-2 text-sm font-medium transition-colors ${f===`direct`?`bg-primary/10 text-primary`:`hover:bg-surface-elevated`}" type="button">Direct Entry</button>
                <button id="tabCalc" class="flex-1 py-2 text-sm font-medium transition-colors ${f===`calculate`?`bg-primary/10 text-primary`:`hover:bg-surface-elevated`}" type="button">Calculate from Dimensions</button>
              </div>

              ${f===`direct`?`
                <div class="flex gap-2">
                  <input type="number" id="directWeight" class="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 2.5" min="0" step="any" />
                  <select id="directWeightUnit" class="bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="kg" selected>kg</option>
                    <option value="g">g</option>
                    <option value="ton">ton</option>
                    <option value="lb">lb</option>
                  </select>
                </div>
              `:`
                <!-- Shape Selector — grouped layout from Steel Weight Calculator -->
                <div class="mb-4 space-y-3">
                  ${o.map(e=>`
                    <div>
                      <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1.5">${e.name}</p>
                      <div class="flex flex-wrap gap-2">
                        ${e.shapes.map(e=>`
                          <button data-shape="${e.id}" class="shape-btn px-3 py-1.5 text-sm rounded-lg border transition-colors ${p===e.id?`bg-primary/10 border-primary text-primary font-medium`:`border-border hover:border-border-hover hover:bg-surface-elevated`}">
                            <span class="mr-1">${e.icon}</span>${e.label}
                          </button>
                        `).join(``)}
                      </div>
                    </div>
                  `).join(``)}
                </div>
                <!-- Dimension Fields with per-field units -->
                <div class="space-y-3" id="dimFields">
                  ${s[p].map(e=>`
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
                <div id="calcWeightDisplay" class="mt-3 px-3 py-2 bg-surface rounded-lg border border-border hidden">
                  <p class="text-xs text-text-muted">Calculated Weight Per Piece</p>
                  <p id="calcWeightValue" class="text-lg font-semibold text-primary mt-0.5">—</p>
                </div>
              `}
            </div>

            <!-- Cost Inputs -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Cost Inputs</h2>
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label for="materialRate" class="text-sm text-text-muted mb-1 block">Material Rate <span class="text-danger">*</span></label>
                  <input type="number" id="materialRate" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 75" min="0" step="any" />
                </div>
                <div>
                  <label for="rateUnit" class="text-sm text-text-muted mb-1 block">Rate Unit</label>
                  <select id="rateUnit" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="Per Kg">Per Kg</option>
                    <option value="Per Ton">Per Ton</option>
                    <option value="Per Gram">Per Gram</option>
                    <option value="Per Pound">Per Pound</option>
                  </select>
                </div>
                <div>
                  <label for="currency" class="text-sm text-text-muted mb-1 block">Currency</label>
                  <select id="currency" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="₹">₹ INR</option>
                    <option value="$">$ USD</option>
                    <option value="€">€ EUR</option>
                    <option value="£">£ GBP</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Production Inputs -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="heading-2-workspace mb-3">Production Inputs</h2>
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label for="quantity" class="text-sm text-text-muted mb-1 block">Quantity</label>
                  <input type="number" id="quantity" value="1" min="1" step="1" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label for="scrapMethod" class="text-sm text-text-muted mb-1 block">Scrap Input Method</label>
                  <select id="scrapMethod" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="percentage" ${m===`percentage`?`selected`:``}>Scrap Percentage (%)</option>
                    <option value="weight" ${m===`weight`?`selected`:``}>Scrap Weight</option>
                  </select>
                </div>
                ${m===`percentage`?`
                <div class="sm:col-span-2">
                  <label for="scrapPct" class="text-sm text-text-muted mb-1 block">Scrap Percentage (%)</label>
                  <input type="number" id="scrapPct" value="0" min="0" max="100" step="any" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                </div>
                `:`
                <div>
                  <label for="scrapWt" class="text-sm text-text-muted mb-1 block">Scrap Weight</label>
                  <input type="number" id="scrapWt" value="" min="0" step="any" placeholder="e.g. 20" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label for="scrapWtUnit" class="text-sm text-text-muted mb-1 block">Scrap Weight Unit</label>
                  <select id="scrapWtUnit" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="ton">ton</option>
                    <option value="lb">lb</option>
                  </select>
                </div>
                `}
              </div>
            </div>

            <!-- Calculate Button -->
            <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white btn-text py-3 rounded-lg transition-colors">Calculate Material Cost</button>
            <button id="resetBtn" class="text-sm text-text-muted hover:text-primary transition-colors underline underline-offset-2">Reset Calculator</button>
          </div>

          <!-- Results -->
          <div class="lg:self-start lg:sticky lg:top-20">
            <div id="resultsCard" class="bg-surface-card border border-border rounded-xl p-5 space-y-5">
              <h2 class="heading-2-workspace">Results</h2>
              ${h?v():`<p class="text-sm text-text-muted">Enter inputs and click Calculate to see results.</p>`}
            </div>
          </div>
        </div>
      `,e({container:document.getElementById(`materialContainer`),onSelect:(e,t)=>{u=e,d=t,document.getElementById(`densityDisplay`).textContent=`${e.toLocaleString()} kg/m³`,b()}}),y()}function v(){if(!h)return``;let e=h,t=e=>e.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});return`
        <div>
          <h3 class="heading-3-label mb-2">Material Summary</h3>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between"><span class="text-text-muted">Material</span><span class="font-medium">${e.material}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Density</span><span class="font-medium">${e.density.toLocaleString()} kg/m³</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Weight Per Piece</span><span class="font-medium">${e.weightPerPiece.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Quantity</span><span class="font-medium">${e.quantity}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Total Finished Weight</span><span class="font-medium">${e.finishedWeight.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Scrap Percentage</span><span class="font-medium">${e.scrapPct.toFixed(2)}%</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Scrap Weight</span><span class="font-medium">${e.scrapWeight.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Required Material</span><span class="font-medium">${e.requiredWeight.toFixed(3)} kg</span></div>
          </div>
        </div>
        <hr class="border-border" />
        <div>
          <h3 class="heading-3-label mb-3">Cost Breakdown</h3>
          <div class="space-y-3">
            <div class="flex justify-between items-center text-sm"><span class="text-text-muted">Material Rate</span><span class="font-medium">${e.currency}${t(e.ratePerKg)}/kg</span></div>
            <div class="bg-surface rounded-lg p-3 border border-border">
              <p class="text-xs text-text-muted mb-0.5">Finished Material Cost</p>
              <p class="text-xs text-text-muted">${e.finishedWeight.toFixed(3)} kg × ${e.currency}${t(e.ratePerKg)}/kg</p>
              <p class="text-sm font-semibold mt-1">= ${e.currency}${t(e.finishedCost)}</p>
            </div>
            <div class="bg-surface rounded-lg p-3 border border-border">
              <p class="text-xs text-text-muted mb-0.5">Scrap Cost</p>
              <p class="text-xs text-text-muted">${e.scrapWeight.toFixed(3)} kg × ${e.currency}${t(e.ratePerKg)}/kg</p>
              <p class="text-sm font-semibold mt-1">= ${e.currency}${t(e.scrapCost)}</p>
            </div>
          </div>
        </div>
        <hr class="border-border" />
        <div>
          <h3 class="heading-3-label mb-2">Final Cost</h3>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between"><span class="text-text-muted">Cost Per Piece</span><span class="font-medium">${e.currency}${t(e.costPerPiece)}</span></div>
            ${e.quantity>1?`<div class="flex justify-between"><span class="text-text-muted">Cost Per Batch</span><span class="font-medium">${e.currency}${t(e.totalCost)}</span></div>`:``}
            <div class="flex justify-between border-t border-border pt-2 mt-2"><span class="font-semibold">Total Material Cost</span><span class="font-bold text-primary text-lg">${e.currency}${t(e.totalCost)}</span></div>
          </div>
        </div>
        <div class="flex gap-3 mt-4">
          <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
          <button id="downloadBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
        </div>
      `}function y(){document.getElementById(`tabDirect`)?.addEventListener(`click`,()=>{f=`direct`,_()}),document.getElementById(`tabCalc`)?.addEventListener(`click`,()=>{f=`calculate`,_()}),g.querySelectorAll(`.shape-btn`).forEach(e=>{e.addEventListener(`click`,()=>{p=e.dataset.shape,h=null,_(),w()})}),document.getElementById(`scrapMethod`)?.addEventListener(`change`,e=>{m=e.target.value,_()}),g.querySelectorAll(`.dim-input`).forEach(e=>e.addEventListener(`input`,b)),g.querySelectorAll(`.dim-unit`).forEach(e=>e.addEventListener(`change`,b)),document.getElementById(`calcBtn`)?.addEventListener(`click`,C),document.getElementById(`resetBtn`)?.addEventListener(`click`,()=>{h=null,f=`direct`,p=`plate`,_(),w()}),document.getElementById(`copyBtn`)?.addEventListener(`click`,E),document.getElementById(`downloadBtn`)?.addEventListener(`click`,D)}function b(){if(f!==`calculate`)return;let e=document.getElementById(`calcWeightDisplay`),t=document.getElementById(`calcWeightValue`);if(!e||!t)return;let n=x();n!==null&&n>0?(e.classList.remove(`hidden`),t.textContent=`${T(n)} kg`):e.classList.add(`hidden`)}function x(){let e=s[p],t={};for(let n of e){let e=g.querySelector(`[data-field="${n.id}"]`),i=g.querySelector(`[data-field-unit="${n.id}"]`);if(!e||!i)return null;let a=parseFloat(e.value);if(!a||a<=0)return null;t[n.id]=a*r[i.value]}let n=l(p,t),i=document.getElementById(`validationMsg`);return n?(i&&(i.textContent=n,i.classList.remove(`hidden`)),null):(i&&i.classList.add(`hidden`),c(p,t)*u)}function S(){if(f===`direct`){let e=parseFloat(document.getElementById(`directWeight`)?.value),t=document.getElementById(`directWeightUnit`)?.value||`kg`;return!e||e<=0?null:e*i[t]}return x()}function C(){let e=S();if(!e||e<=0){alert(`Please enter valid weight or dimensions.`);return}let t=parseFloat(document.getElementById(`materialRate`)?.value);if(!t||t<=0){alert(`Please enter a valid material rate.`);return}let n=document.getElementById(`rateUnit`)?.value||`Per Kg`,r=document.getElementById(`currency`)?.value||`₹`,o=Math.max(1,parseInt(document.getElementById(`quantity`)?.value)||1),s=t*a[n],c=e*o,l,f;if(m===`weight`){let e=parseFloat(document.getElementById(`scrapWt`)?.value),t=document.getElementById(`scrapWtUnit`)?.value||`kg`;if(!e||e<0){alert(`Please enter a valid scrap weight.`);return}l=e*i[t],f=c>0?l/c*100:0}else f=Math.max(0,Math.min(100,parseFloat(document.getElementById(`scrapPct`)?.value)||0)),l=f/100*c;let p=c+l,g=p*s,_=g/o,y=l*s;h={material:d,density:u,weightPerPiece:e,quantity:o,finishedWeight:c,scrapPct:f,scrapWeight:l,requiredWeight:p,ratePerKg:s,currency:r,costPerPiece:_,finishedCost:c*s,scrapCost:y,totalCost:g};let b=document.getElementById(`resultsCard`);b&&(b.innerHTML=`<h2 class="heading-2-workspace">Results</h2>${v()}`,b.classList.add(`result-fade-in`),document.getElementById(`copyBtn`)?.addEventListener(`click`,E),document.getElementById(`downloadBtn`)?.addEventListener(`click`,D),setTimeout(()=>b.scrollIntoView({behavior:`smooth`,block:`start`}),50)),w()}function w(){let e=document.getElementById(`mobileStickyBar`),t=document.getElementById(`mobileStickyValue`);h?(e.classList.remove(`hidden`),t.textContent=`${h.currency}${h.totalCost.toFixed(2)}`):(e.classList.add(`hidden`),t.textContent=`—`)}function T(e){return e===0?`0`:Math.abs(e)>=1e3?e.toLocaleString(void 0,{maximumFractionDigits:2}):Math.abs(e)>=1?e.toFixed(3):Math.abs(e)>=.001?e.toFixed(4):e.toExponential(3)}function E(){if(!h)return;let e=h,t=e=>e.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});n({calculatorName:`Material Cost Calculator`,calculatorSlug:`material-cost-calculator`,inputs:[{label:`Material`,value:e.material},{label:`Density`,value:`${e.density.toLocaleString()} kg/m³`},{label:`Weight/Piece`,value:`${e.weightPerPiece.toFixed(3)} kg`},{label:`Quantity`,value:String(e.quantity)},{label:`Scrap Weight`,value:`${e.scrapWeight.toFixed(3)} kg`},{label:`Rate`,value:`${e.currency}${t(e.ratePerKg)}/kg`}],results:[{label:`Total Finished Weight`,value:`${e.finishedWeight.toFixed(3)} kg`},{label:`Required Material`,value:`${e.requiredWeight.toFixed(3)} kg`},{label:`Cost Per Piece`,value:`${e.currency}${t(e.costPerPiece)}`},{label:`Total Material Cost`,value:`${e.currency}${t(e.totalCost)}`}]})}function D(){if(!h)return;let e=h,n=e=>e.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});t({calculatorName:`Material Cost Calculator`,calculatorSlug:`material-cost-calculator`,inputs:[{label:`Material`,value:e.material},{label:`Density`,value:`${e.density.toLocaleString()} kg/m³`},{label:`Weight/Piece`,value:`${e.weightPerPiece.toFixed(3)} kg`},{label:`Quantity`,value:String(e.quantity)},{label:`Scrap Weight`,value:`${e.scrapWeight.toFixed(3)} kg`},{label:`Required Material`,value:`${e.requiredWeight.toFixed(3)} kg`},{label:`Rate`,value:`${e.currency}${n(e.ratePerKg)}/kg`}],results:[{label:`Finished Material Cost`,value:`${e.currency}${n(e.finishedCost)}`},{label:`Scrap Cost`,value:`${e.currency}${n(e.scrapCost)}`},{label:`Cost Per Piece`,value:`${e.currency}${n(e.costPerPiece)}`},{label:`Total Material Cost`,value:`${e.currency}${n(e.totalCost)}`}]})}document.getElementById(`mobileStickyBar`)?.addEventListener(`click`,()=>{document.getElementById(`resultsCard`)?.scrollIntoView({behavior:`smooth`,block:`start`})}),_();