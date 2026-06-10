import{c as S}from"./material-dropdown.aTjvk9ij.js";import{c as T,d as I}from"./result-actions.CPR9_k4l.js";const M={mm:.001,cm:.01,m:1,inch:.0254,ft:.3048},$={kg:1,g:.001,ton:1e3,lb:.453592},q={"Per Kg":1,"Per Ton":.001,"Per Gram":1e3,"Per Pound":2.20462},D=[{name:"Flat Products",shapes:[{id:"plate",label:"Plate",icon:"▬"},{id:"sheet",label:"Sheet",icon:"▭"},{id:"flat-bar",label:"Flat Bar",icon:"▬"}]},{name:"Bar Products",shapes:[{id:"round-bar",label:"Round Bar",icon:"●"},{id:"square-bar",label:"Square Bar",icon:"■"},{id:"hex-bar",label:"Hex Bar",icon:"⬡"}]},{name:"Tubular Products",shapes:[{id:"pipe",label:"Pipe",icon:"◎"},{id:"round-tube",label:"Round Tube",icon:"◎"},{id:"square-tube",label:"Square Tube",icon:"▣"},{id:"rect-tube",label:"Rect Tube",icon:"▣"}]},{name:"Structural Products",shapes:[{id:"equal-angle",label:"Equal Angle",icon:"∟"},{id:"unequal-angle",label:"Unequal Angle",icon:"∟"},{id:"channel",label:"Channel",icon:"ᑕ"},{id:"i-beam",label:"I Beam",icon:"Ꮋ"},{id:"t-beam",label:"T Beam",icon:"⊤"}]}],w={plate:[{id:"length",label:"Length",placeholder:"e.g. 2500",defaultUnit:"mm"},{id:"width",label:"Width",placeholder:"e.g. 1250",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 3",defaultUnit:"mm"}],sheet:[{id:"length",label:"Length",placeholder:"e.g. 2500",defaultUnit:"mm"},{id:"width",label:"Width",placeholder:"e.g. 1250",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 1.2",defaultUnit:"mm"}],"flat-bar":[{id:"width",label:"Width",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"round-bar":[{id:"diameter",label:"Diameter",placeholder:"e.g. 25",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"square-bar":[{id:"side",label:"Side Length",placeholder:"e.g. 20",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"hex-bar":[{id:"af",label:"Across Flats",placeholder:"e.g. 25",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],pipe:[{id:"od",label:"Outer Diameter",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 3",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"round-tube":[{id:"od",label:"Outer Diameter",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"square-tube":[{id:"width",label:"Width",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"height",label:"Height",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"rect-tube":[{id:"width",label:"Width",placeholder:"e.g. 60",defaultUnit:"mm"},{id:"height",label:"Height",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"equal-angle":[{id:"leg",label:"Leg Size",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 5",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"unequal-angle":[{id:"legA",label:"Leg A",placeholder:"e.g. 75",defaultUnit:"mm"},{id:"legB",label:"Leg B",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],channel:[{id:"webH",label:"Web Height",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 5",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"i-beam":[{id:"height",label:"Overall Height",placeholder:"e.g. 200",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"webT",label:"Web Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"flangeT",label:"Flange Thickness",placeholder:"e.g. 10",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"t-beam":[{id:"height",label:"Overall Height",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"webT",label:"Web Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"flangeT",label:"Flange Thickness",placeholder:"e.g. 10",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}]};function R(t,e){switch(t){case"plate":case"sheet":return e.length*e.width*e.thickness;case"flat-bar":return e.width*e.thickness*e.length;case"round-bar":return Math.PI/4*e.diameter**2*e.length;case"square-bar":return e.side**2*e.length;case"hex-bar":return Math.sqrt(3)/2*e.af**2*e.length;case"pipe":case"round-tube":{const l=e.od-2*e.wt;return Math.PI/4*(e.od**2-l**2)*e.length}case"square-tube":case"rect-tube":{const l=e.width*e.height,a=(e.width-2*e.wt)*(e.height-2*e.wt);return(l-a)*e.length}case"equal-angle":return(2*e.leg-e.thickness)*e.thickness*e.length;case"unequal-angle":return(e.legA+e.legB-e.thickness)*e.thickness*e.length;case"channel":return(e.webH*e.thickness+2*(e.flangeW-e.thickness)*e.thickness)*e.length;case"i-beam":{const l=2*e.flangeW*e.flangeT,a=(e.height-2*e.flangeT)*e.webT;return(l+a)*e.length}case"t-beam":{const l=e.flangeW*e.flangeT,a=(e.height-e.flangeT)*e.webT;return(l+a)*e.length}}return 0}function j(t,e){for(const[l,a]of Object.entries(e))if(a<=0)return`${l} must be greater than zero`;return(t==="pipe"||t==="round-tube")&&e.wt>=e.od/2?"Wall thickness must be less than half the outer diameter":(t==="square-tube"||t==="rect-tube")&&(e.wt>=e.width/2||e.wt>=e.height/2)?"Wall thickness must be less than half the smallest side":t==="i-beam"&&e.flangeT*2>=e.height?"Flange thickness × 2 must be less than overall height":t==="t-beam"&&e.flangeT>=e.height?"Flange thickness must be less than overall height":null}let h=7850,P="CRCA",s="direct",c="plate",p="percentage",r=null;const m=document.getElementById("app");function u(){m.innerHTML=`
        <div class="grid lg:grid-cols-[1fr_380px] gap-6">
          <div class="space-y-6">
            <!-- Material -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="font-semibold mb-3">Material Selection</h2>
              <div id="materialContainer"></div>
              <div class="mt-3 flex items-center gap-2 text-sm text-text-muted">
                <span>Density:</span>
                <span id="densityDisplay" class="font-medium text-text">${h.toLocaleString()} kg/m³</span>
              </div>
            </div>

            <!-- Weight Input -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="font-semibold mb-3">Weight Per Piece</h2>
              <div class="flex border border-border rounded-lg overflow-hidden mb-4">
                <button id="tabDirect" class="flex-1 py-2 text-sm font-medium transition-colors ${s==="direct"?"bg-primary/10 text-primary":"hover:bg-surface-elevated"}" type="button">Direct Entry</button>
                <button id="tabCalc" class="flex-1 py-2 text-sm font-medium transition-colors ${s==="calculate"?"bg-primary/10 text-primary":"hover:bg-surface-elevated"}" type="button">Calculate from Dimensions</button>
              </div>

              ${s==="direct"?`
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
                  ${D.map(e=>`
                    <div>
                      <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1.5">${e.name}</p>
                      <div class="flex flex-wrap gap-2">
                        ${e.shapes.map(l=>`
                          <button data-shape="${l.id}" class="shape-btn px-3 py-1.5 text-sm rounded-lg border transition-colors ${c===l.id?"bg-primary/10 border-primary text-primary font-medium":"border-border hover:border-border-hover hover:bg-surface-elevated"}">
                            <span class="mr-1">${l.icon}</span>${l.label}
                          </button>
                        `).join("")}
                      </div>
                    </div>
                  `).join("")}
                </div>
                <!-- Dimension Fields with per-field units -->
                <div class="space-y-3" id="dimFields">
                  ${w[c].map(e=>`
                    <div>
                      <label for="dim-${e.id}" class="text-sm text-text-muted mb-1 block">${e.label}</label>
                      <div class="flex gap-2">
                        <input type="number" id="dim-${e.id}" data-field="${e.id}" class="dim-input flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="${e.placeholder}" min="0" step="any" />
                        <select data-field-unit="${e.id}" class="dim-unit bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                          ${["mm","cm","m","inch","ft"].map(l=>`<option value="${l}" ${e.defaultUnit===l?"selected":""}>${l}</option>`).join("")}
                        </select>
                      </div>
                    </div>
                  `).join("")}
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
              <h2 class="font-semibold mb-3">Cost Inputs</h2>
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
              <h2 class="font-semibold mb-3">Production Inputs</h2>
              <div class="grid sm:grid-cols-2 gap-4">
                <div>
                  <label for="quantity" class="text-sm text-text-muted mb-1 block">Quantity</label>
                  <input type="number" id="quantity" value="1" min="1" step="1" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label for="scrapMethod" class="text-sm text-text-muted mb-1 block">Scrap Input Method</label>
                  <select id="scrapMethod" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary">
                    <option value="percentage" ${p==="percentage"?"selected":""}>Scrap Percentage (%)</option>
                    <option value="weight" ${p==="weight"?"selected":""}>Scrap Weight</option>
                  </select>
                </div>
                ${p==="percentage"?`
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
            <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Material Cost</button>
            <button id="resetBtn" class="text-sm text-text-muted hover:text-primary transition-colors underline underline-offset-2">Reset Calculator</button>
          </div>

          <!-- Results -->
          <div class="lg:self-start lg:sticky lg:top-20">
            <div id="resultsCard" class="bg-surface-card border border-border rounded-xl p-5 space-y-5">
              <h2 class="font-semibold">Results</h2>
              ${r?W():'<p class="text-sm text-text-muted">Enter inputs and click Calculate to see results.</p>'}
            </div>
          </div>
        </div>
      `;const t=document.getElementById("materialContainer");S({container:t,onSelect:(e,l)=>{h=e,P=l,document.getElementById("densityDisplay").textContent=`${e.toLocaleString()} kg/m³`,x()}}),A()}function W(){if(!r)return"";const t=r,e=l=>l.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});return`
        <div>
          <h3 class="text-sm font-medium text-text-muted uppercase tracking-wide mb-2">Material Summary</h3>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between"><span class="text-text-muted">Material</span><span class="font-medium">${t.material}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Density</span><span class="font-medium">${t.density.toLocaleString()} kg/m³</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Weight Per Piece</span><span class="font-medium">${t.weightPerPiece.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Quantity</span><span class="font-medium">${t.quantity}</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Total Finished Weight</span><span class="font-medium">${t.finishedWeight.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Scrap Percentage</span><span class="font-medium">${t.scrapPct.toFixed(2)}%</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Scrap Weight</span><span class="font-medium">${t.scrapWeight.toFixed(3)} kg</span></div>
            <div class="flex justify-between"><span class="text-text-muted">Required Material</span><span class="font-medium">${t.requiredWeight.toFixed(3)} kg</span></div>
          </div>
        </div>
        <hr class="border-border" />
        <div>
          <h3 class="text-sm font-medium text-text-muted uppercase tracking-wide mb-3">Cost Breakdown</h3>
          <div class="space-y-3">
            <div class="flex justify-between items-center text-sm"><span class="text-text-muted">Material Rate</span><span class="font-medium">${t.currency}${e(t.ratePerKg)}/kg</span></div>
            <div class="bg-surface rounded-lg p-3 border border-border">
              <p class="text-xs text-text-muted mb-0.5">Finished Material Cost</p>
              <p class="text-xs text-text-muted">${t.finishedWeight.toFixed(3)} kg × ${t.currency}${e(t.ratePerKg)}/kg</p>
              <p class="text-sm font-semibold mt-1">= ${t.currency}${e(t.finishedCost)}</p>
            </div>
            <div class="bg-surface rounded-lg p-3 border border-border">
              <p class="text-xs text-text-muted mb-0.5">Scrap Cost</p>
              <p class="text-xs text-text-muted">${t.scrapWeight.toFixed(3)} kg × ${t.currency}${e(t.ratePerKg)}/kg</p>
              <p class="text-sm font-semibold mt-1">= ${t.currency}${e(t.scrapCost)}</p>
            </div>
          </div>
        </div>
        <hr class="border-border" />
        <div>
          <h3 class="text-sm font-medium text-text-muted uppercase tracking-wide mb-2">Final Cost</h3>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between"><span class="text-text-muted">Cost Per Piece</span><span class="font-medium">${t.currency}${e(t.costPerPiece)}</span></div>
            ${t.quantity>1?`<div class="flex justify-between"><span class="text-text-muted">Cost Per Batch</span><span class="font-medium">${t.currency}${e(t.totalCost)}</span></div>`:""}
            <div class="flex justify-between border-t border-border pt-2 mt-2"><span class="font-semibold">Total Material Cost</span><span class="font-bold text-primary text-lg">${t.currency}${e(t.totalCost)}</span></div>
          </div>
        </div>
        <div class="flex gap-3 mt-4">
          <button id="copyBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Copy Results</button>
          <button id="downloadBtn" class="flex-1 py-2 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors">Download PDF</button>
        </div>
      `}function A(){document.getElementById("tabDirect")?.addEventListener("click",()=>{s="direct",u()}),document.getElementById("tabCalc")?.addEventListener("click",()=>{s="calculate",u()}),m.querySelectorAll(".shape-btn").forEach(t=>{t.addEventListener("click",()=>{c=t.dataset.shape,r=null,u(),v()})}),document.getElementById("scrapMethod")?.addEventListener("change",t=>{p=t.target.value,u()}),m.querySelectorAll(".dim-input").forEach(t=>t.addEventListener("input",x)),m.querySelectorAll(".dim-unit").forEach(t=>t.addEventListener("change",x)),document.getElementById("calcBtn")?.addEventListener("click",H),document.getElementById("resetBtn")?.addEventListener("click",()=>{r=null,s="direct",c="plate",u(),v()}),document.getElementById("copyBtn")?.addEventListener("click",C),document.getElementById("downloadBtn")?.addEventListener("click",B)}function x(){if(s!=="calculate")return;const t=document.getElementById("calcWeightDisplay"),e=document.getElementById("calcWeightValue");if(!t||!e)return;const l=U();l!==null&&l>0?(t.classList.remove("hidden"),e.textContent=`${V(l)} kg`):t.classList.add("hidden")}function U(){const t=w[c],e={};for(const o of t){const d=m.querySelector(`[data-field="${o.id}"]`),i=m.querySelector(`[data-field-unit="${o.id}"]`);if(!d||!i)return null;const n=parseFloat(d.value);if(!n||n<=0)return null;e[o.id]=n*M[i.value]}const l=j(c,e),a=document.getElementById("validationMsg");return l?(a&&(a.textContent=l,a.classList.remove("hidden")),null):(a&&a.classList.add("hidden"),R(c,e)*h)}function K(){if(s==="direct"){const t=parseFloat(document.getElementById("directWeight")?.value),e=document.getElementById("directWeightUnit")?.value||"kg";return!t||t<=0?null:t*$[e]}return U()}function H(){const t=K();if(!t||t<=0){alert("Please enter valid weight or dimensions.");return}const e=parseFloat(document.getElementById("materialRate")?.value);if(!e||e<=0){alert("Please enter a valid material rate.");return}const l=document.getElementById("rateUnit")?.value||"Per Kg",a=document.getElementById("currency")?.value||"₹",o=Math.max(1,parseInt(document.getElementById("quantity")?.value)||1),d=e*q[l],i=t*o;let n,g;if(p==="weight"){const f=parseFloat(document.getElementById("scrapWt")?.value),F=document.getElementById("scrapWtUnit")?.value||"kg";if(!f||f<0){alert("Please enter a valid scrap weight.");return}n=f*$[F],g=i>0?n/i*100:0}else g=Math.max(0,Math.min(100,parseFloat(document.getElementById("scrapPct")?.value)||0)),n=i*(g/100);const y=i+n,k=y*d,E=k/o,L=n*d;r={material:P,density:h,weightPerPiece:t,quantity:o,finishedWeight:i,scrapPct:g,scrapWeight:n,requiredWeight:y,ratePerKg:d,currency:a,costPerPiece:E,finishedCost:i*d,scrapCost:L,totalCost:k};const b=document.getElementById("resultsCard");b&&(b.innerHTML=`<h2 class="font-semibold">Results</h2>${W()}`,b.classList.add("result-fade-in"),document.getElementById("copyBtn")?.addEventListener("click",C),document.getElementById("downloadBtn")?.addEventListener("click",B),setTimeout(()=>b.scrollIntoView({behavior:"smooth",block:"start"}),50)),v()}function v(){const t=document.getElementById("mobileStickyBar"),e=document.getElementById("mobileStickyValue");r?(t.classList.remove("hidden"),e.textContent=`${r.currency}${r.totalCost.toFixed(2)}`):(t.classList.add("hidden"),e.textContent="—")}function V(t){return t===0?"0":Math.abs(t)>=1e3?t.toLocaleString(void 0,{maximumFractionDigits:2}):Math.abs(t)>=1?t.toFixed(3):Math.abs(t)>=.001?t.toFixed(4):t.toExponential(3)}function C(){if(!r)return;const t=r,e=l=>l.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});T({calculatorName:"Material Cost Calculator",calculatorSlug:"material-cost-calculator",inputs:[{label:"Material",value:t.material},{label:"Density",value:`${t.density.toLocaleString()} kg/m³`},{label:"Weight/Piece",value:`${t.weightPerPiece.toFixed(3)} kg`},{label:"Quantity",value:String(t.quantity)},{label:"Scrap Weight",value:`${t.scrapWeight.toFixed(3)} kg`},{label:"Rate",value:`${t.currency}${e(t.ratePerKg)}/kg`}],results:[{label:"Total Finished Weight",value:`${t.finishedWeight.toFixed(3)} kg`},{label:"Required Material",value:`${t.requiredWeight.toFixed(3)} kg`},{label:"Cost Per Piece",value:`${t.currency}${e(t.costPerPiece)}`},{label:"Total Material Cost",value:`${t.currency}${e(t.totalCost)}`}]})}function B(){if(!r)return;const t=r,e=l=>l.toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2});I({calculatorName:"Material Cost Calculator",calculatorSlug:"material-cost-calculator",inputs:[{label:"Material",value:t.material},{label:"Density",value:`${t.density.toLocaleString()} kg/m³`},{label:"Weight/Piece",value:`${t.weightPerPiece.toFixed(3)} kg`},{label:"Quantity",value:String(t.quantity)},{label:"Scrap Weight",value:`${t.scrapWeight.toFixed(3)} kg`},{label:"Required Material",value:`${t.requiredWeight.toFixed(3)} kg`},{label:"Rate",value:`${t.currency}${e(t.ratePerKg)}/kg`}],results:[{label:"Finished Material Cost",value:`${t.currency}${e(t.finishedCost)}`},{label:"Scrap Cost",value:`${t.currency}${e(t.scrapCost)}`},{label:"Cost Per Piece",value:`${t.currency}${e(t.costPerPiece)}`},{label:"Total Material Cost",value:`${t.currency}${e(t.totalCost)}`}]})}document.getElementById("mobileStickyBar")?.addEventListener("click",()=>{document.getElementById("resultsCard")?.scrollIntoView({behavior:"smooth",block:"start"})});u();
