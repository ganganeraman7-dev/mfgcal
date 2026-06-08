import{c as V}from"./material-dropdown.aTjvk9ij.js";const B={mm:.001,cm:.01,m:1,inch:.0254,ft:.3048},E={kg:1,g:1e3,lb:2.20462,ton:.001},j={"mm³":1e9,"cm³":1e6,"m³":1,"in³":61023.7},H={"kg/m³":1,"g/cm³":1e3,"lb/in³":27679.9},M=[{name:"Flat Products",shapes:[{id:"plate",label:"Plate",icon:"▬"},{id:"sheet",label:"Sheet",icon:"▭"},{id:"flat-bar",label:"Flat Bar",icon:"▬"}]},{name:"Bar Products",shapes:[{id:"round-bar",label:"Round Bar",icon:"●"},{id:"square-bar",label:"Square Bar",icon:"■"},{id:"hex-bar",label:"Hex Bar",icon:"⬡"}]},{name:"Tubular Products",shapes:[{id:"pipe",label:"Pipe",icon:"◎"},{id:"round-tube",label:"Round Tube",icon:"◎"},{id:"square-tube",label:"Square Tube",icon:"▣"},{id:"rect-tube",label:"Rect Tube",icon:"▣"}]},{name:"Structural Products",shapes:[{id:"equal-angle",label:"Equal Angle",icon:"∟"},{id:"unequal-angle",label:"Unequal Angle",icon:"∟"},{id:"channel",label:"Channel",icon:"ᑕ"},{id:"i-beam",label:"I Beam",icon:"Ꮋ"},{id:"t-beam",label:"T Beam",icon:"⊤"}]}],I={plate:[{id:"length",label:"Length",placeholder:"e.g. 2500",defaultUnit:"mm"},{id:"width",label:"Width",placeholder:"e.g. 1250",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 3",defaultUnit:"mm"}],sheet:[{id:"length",label:"Length",placeholder:"e.g. 2500",defaultUnit:"mm"},{id:"width",label:"Width",placeholder:"e.g. 1250",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 1.2",defaultUnit:"mm"}],"flat-bar":[{id:"width",label:"Width",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"round-bar":[{id:"diameter",label:"Diameter",placeholder:"e.g. 25",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"square-bar":[{id:"side",label:"Side Length",placeholder:"e.g. 20",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"hex-bar":[{id:"af",label:"Across Flats",placeholder:"e.g. 25",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],pipe:[{id:"od",label:"Outer Diameter",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 3",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 1000",defaultUnit:"mm"}],"round-tube":[{id:"od",label:"Outer Diameter",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"square-tube":[{id:"width",label:"Width",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"height",label:"Height",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"rect-tube":[{id:"width",label:"Width",placeholder:"e.g. 60",defaultUnit:"mm"},{id:"height",label:"Height",placeholder:"e.g. 40",defaultUnit:"mm"},{id:"wt",label:"Wall Thickness",placeholder:"e.g. 2",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"equal-angle":[{id:"leg",label:"Leg Size",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 5",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"unequal-angle":[{id:"legA",label:"Leg A",placeholder:"e.g. 75",defaultUnit:"mm"},{id:"legB",label:"Leg B",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],channel:[{id:"webH",label:"Web Height",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 50",defaultUnit:"mm"},{id:"thickness",label:"Thickness",placeholder:"e.g. 5",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"i-beam":[{id:"height",label:"Overall Height",placeholder:"e.g. 200",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"webT",label:"Web Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"flangeT",label:"Flange Thickness",placeholder:"e.g. 10",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}],"t-beam":[{id:"height",label:"Overall Height",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"flangeW",label:"Flange Width",placeholder:"e.g. 100",defaultUnit:"mm"},{id:"webT",label:"Web Thickness",placeholder:"e.g. 6",defaultUnit:"mm"},{id:"flangeT",label:"Flange Thickness",placeholder:"e.g. 10",defaultUnit:"mm"},{id:"length",label:"Length",placeholder:"e.g. 6000",defaultUnit:"mm"}]};function O(t,e){switch(t){case"plate":case"sheet":return e.length*e.width*e.thickness;case"flat-bar":return e.width*e.thickness*e.length;case"round-bar":return Math.PI/4*e.diameter**2*e.length;case"square-bar":return e.side**2*e.length;case"hex-bar":return Math.sqrt(3)/2*e.af**2*e.length;case"pipe":case"round-tube":{const l=e.od-2*e.wt;return Math.PI/4*(e.od**2-l**2)*e.length}case"square-tube":case"rect-tube":{const l=e.width*e.height,a=(e.width-2*e.wt)*(e.height-2*e.wt);return(l-a)*e.length}case"equal-angle":return(2*e.leg-e.thickness)*e.thickness*e.length;case"unequal-angle":return(e.legA+e.legB-e.thickness)*e.thickness*e.length;case"channel":return(e.webH*e.thickness+2*(e.flangeW-e.thickness)*e.thickness)*e.length;case"i-beam":{const l=2*e.flangeW*e.flangeT,a=(e.height-2*e.flangeT)*e.webT;return(l+a)*e.length}case"t-beam":{const l=e.flangeW*e.flangeT,a=(e.height-e.flangeT)*e.webT;return(l+a)*e.length}}return 0}function Q(t,e){for(const[l,a]of Object.entries(e))if(a<=0)return`${l} must be greater than zero`;return(t==="pipe"||t==="round-tube")&&e.wt>=e.od/2?"Wall thickness must be less than half the outer diameter":(t==="square-tube"||t==="rect-tube")&&(e.wt>=e.width/2||e.wt>=e.height/2)?"Wall thickness must be less than half the smallest side":t==="i-beam"&&e.flangeT*2>=e.height?"Flange thickness × 2 must be less than overall height":t==="t-beam"&&e.flangeT>=e.height?"Flange thickness must be less than overall height":null}let s="plate",W=7850,F="CRCA",u=!1,p=7850,b="kg/m³",o="kg",f="mm³",h=!1;const d=document.getElementById("app");function L(){d.innerHTML=`
        <div class="grid lg:grid-cols-[1fr_340px] gap-6">
          <!-- Left: Inputs -->
          <div class="space-y-6">
            <!-- Shape Selector -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="font-semibold mb-3">Select Shape</h2>
              <div class="space-y-3">
                ${M.map(e=>`
                  <div>
                    <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1.5">${e.name}</p>
                    <div class="flex flex-wrap gap-2">
                      ${e.shapes.map(l=>`
                        <button data-shape="${l.id}" class="shape-btn px-3 py-2 text-sm rounded-lg border transition-colors ${s===l.id?"bg-primary/10 border-primary text-primary font-medium":"border-border hover:border-border-hover hover:bg-surface-elevated"}" aria-label="Select ${l.label}">
                          <span class="mr-1">${l.icon}</span>${l.label}
                        </button>
                      `).join("")}
                    </div>
                  </div>
                `).join("")}
              </div>
            </div>

            <!-- Material -->
            <div id="materialSection" class="bg-surface-card border border-border rounded-xl p-5">
              <h2 class="font-semibold mb-3">Material</h2>
              <div id="materialContainer"></div>
              <!-- Custom Density Toggle -->
              <label class="flex items-center gap-2 mt-4 cursor-pointer text-sm">
                <input type="checkbox" id="customDensityToggle" class="w-4 h-4 accent-primary" ${u?"checked":""} />
                <span>Use Custom Density</span>
              </label>
              <div id="customDensityFields" class="${u?"":"hidden"} mt-3 flex gap-2">
                <input id="customDensityVal" type="number" value="${p}" class="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary text-sm" placeholder="Density" />
                <select id="customDensityUnitSel" class="bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                  ${["kg/m³","g/cm³","lb/in³"].map(e=>`<option value="${e}" ${b===e?"selected":""}>${e}</option>`).join("")}
                </select>
              </div>
            </div>

            <!-- Dimensions -->
            <div class="bg-surface-card border border-border rounded-xl p-5">
              <div class="flex items-center justify-between mb-3">
                <h2 class="font-semibold">Dimensions</h2>
                <label class="flex items-center gap-1.5 cursor-pointer text-xs text-text-muted">
                  <input type="checkbox" id="mixedUnitsToggle" class="w-3.5 h-3.5 accent-primary" ${h?"checked":""} />
                  <span>Allow Mixed Units</span>
                </label>
              </div>
              <div id="mixedUnitsWarning" class="${h?"":"hidden"} mb-3 px-3 py-2 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning">⚠ Using multiple units can increase the risk of input errors.</div>
              <div class="space-y-3" id="dimensionFields">
                ${I[s].map(e=>`
                  <div>
                    <label class="text-sm text-text-muted mb-1 block">${e.label}</label>
                    <div class="flex gap-2">
                      <input type="number" data-field="${e.id}" class="dim-input flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="${e.placeholder}" min="0" step="any" />
                      <select data-field-unit="${e.id}" class="dim-unit bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text focus:outline-none focus:border-primary">
                        ${["mm","cm","m","inch","ft"].map(l=>`<option value="${l}" ${e.defaultUnit===l?"selected":""}>${l}</option>`).join("")}
                      </select>
                    </div>
                  </div>
                `).join("")}
              </div>
              <div id="validationMsg" class="mt-3 text-sm text-danger hidden"></div>

              <!-- Quantity -->
              <div class="mt-4 pt-4 border-t border-border">
                <label class="text-sm text-text-muted mb-1 block">Quantity</label>
                <input type="number" id="quantity" value="1" min="1" step="1" class="w-32 bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
                <p class="text-xs text-text-muted mt-1.5">Total Weight = Unit Weight × Quantity</p>
              </div>
            </div>

            <!-- Calculate Button -->
            <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-semibold py-3 rounded-lg transition-colors">Calculate Weight</button>

            <!-- Reset -->
            <button id="resetBtn" class="text-sm text-text-muted hover:text-primary transition-colors underline underline-offset-2">Reset Calculator</button>
          </div>

          <!-- Right: Results (Sticky) -->
          <div class="lg:self-start lg:sticky lg:top-20">
            <div id="resultsCard" class="bg-surface-card border border-border rounded-xl p-5 space-y-4">
              <h2 class="font-semibold">Results</h2>

              <!-- Weight Unit -->
              <div class="flex items-center gap-2 text-sm">
                <span class="text-text-muted">Weight unit:</span>
                <select id="weightUnitSel" class="bg-surface border border-border rounded-lg px-2 py-1 text-sm text-text focus:outline-none focus:border-primary">
                  ${["kg","g","lb","ton"].map(e=>`<option value="${e}" ${o===e?"selected":""}>${e}</option>`).join("")}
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
                    ${["mm³","cm³","m³","in³"].map(e=>`<option value="${e}" ${f===e?"selected":""}>${e}</option>`).join("")}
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

              <!-- Copy -->
              <button id="copyBtn" class="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Copy Results</button>
            </div>
          </div>
        </div>
      `;const t=document.getElementById("materialContainer");V({container:t,onSelect:(e,l)=>{W=e,F=l}}),K()}function K(){d.querySelectorAll(".shape-btn").forEach(t=>{t.addEventListener("click",()=>{s=t.dataset.shape,L(),document.getElementById("materialSection")?.scrollIntoView({behavior:"smooth",block:"start"});const e=d.querySelector(".dim-input");e&&setTimeout(()=>e.focus(),300)})}),d.querySelectorAll(".dim-unit").forEach(t=>{t.addEventListener("change",e=>{const l=e.target,a=l.value;if(!h){const n=d.querySelectorAll(".dim-unit"),i=d.querySelectorAll(".dim-input");n.forEach((r,g)=>{const m=r.value;if(r===l)return;const x=i[g],y=(parseFloat(x.value)||0)*B[m]/B[a];x.value=parseFloat(y.toPrecision(6)).toString(),r.value=a})}})}),document.getElementById("mixedUnitsToggle").addEventListener("change",t=>{h=t.target.checked,document.getElementById("mixedUnitsWarning").classList.toggle("hidden",!h)}),document.getElementById("customDensityToggle").addEventListener("change",t=>{u=t.target.checked,document.getElementById("customDensityFields").classList.toggle("hidden",!u)}),document.getElementById("customDensityVal").addEventListener("input",t=>{p=parseFloat(t.target.value)||0}),document.getElementById("customDensityUnitSel").addEventListener("change",t=>{b=t.target.value}),document.getElementById("weightUnitSel").addEventListener("change",t=>{o=t.target.value}),document.getElementById("volumeUnitSel").addEventListener("change",t=>{f=t.target.value}),document.getElementById("calcBtn").addEventListener("click",()=>{N();const t=document.getElementById("resultsCard");if(document.getElementById("totalWeight").textContent==="—")return;document.getElementById("mobileStickyBar").classList.remove("hidden");const l=t.getBoundingClientRect();l.top>=0&&l.bottom<=window.innerHeight||setTimeout(()=>t.scrollIntoView({behavior:"smooth",block:"center"}),50),setTimeout(()=>{t.querySelectorAll(".text-3xl, .text-lg.font-semibold").forEach(n=>{n.classList.remove("result-updated"),n.offsetWidth,n.classList.add("result-updated")})},100)}),document.getElementById("resetBtn").addEventListener("click",()=>{s="plate",u=!1,p=7850,b="kg/m³",o="kg",f="mm³",h=!1,document.getElementById("mobileStickyBar").classList.add("hidden"),L()}),document.getElementById("copyBtn").addEventListener("click",z)}function N(){const t=I[s],e={};let l=!1;for(const c of t){const v=d.querySelector(`[data-field="${c.id}"]`),k=d.querySelector(`[data-field-unit="${c.id}"]`);if(v.value===""){l=!0;continue}const D=parseFloat(v.value)||0,$=k.value;e[c.id]=D*B[$]}const a=document.getElementById("validationMsg");if(l){a.classList.add("hidden"),U("—","—","—","—","—");return}const n=Q(s,e);if(n){a.textContent=n,a.classList.remove("hidden"),U("—","—","—","—","—");return}a.classList.add("hidden");let i,r;if(u?(i=p*H[b],r=`${p} ${b}`):(i=W,r=`${W.toLocaleString()} kg/m³`),i<=0){U("—","—","—","—","—");return}const g=O(s,e),m=Math.max(1,parseInt(document.getElementById("quantity").value)||1),x=g*i*m,T=g*i,S=t.find(c=>c.id==="length");let y="—";if(S){const c=d.querySelector('[data-field="length"]'),v=d.querySelector('[data-field-unit="length"]').value,k=(parseFloat(c.value)||0)*B[v];if(k>0){const $=g*i/k*E[o];y=`${w($)} ${o}/m`}}const P=x*E[o],R=g*m*j[f],A=T*E[o],q=document.getElementById("perPieceBlock"),C=document.getElementById("qtyDisplayBlock");m>1?(q.classList.remove("hidden"),C.classList.remove("hidden"),document.getElementById("perPieceWeight").textContent=`${w(A)} ${o}`,document.getElementById("qtyDisplay").textContent=String(m)):(q.classList.add("hidden"),C.classList.add("hidden")),U(`${w(P)} ${o}`,y,`${w(R)} ${f}`,r,u?"Custom":F)}function U(t,e,l,a,n){document.getElementById("totalWeight").textContent=t,document.getElementById("unitWeight").textContent=e,document.getElementById("volumeResult").textContent=l,document.getElementById("densityUsed").textContent=a,document.getElementById("materialResult").textContent=n;const i=document.getElementById("mobileStickyWeight");i.textContent=t,i.classList.remove("sticky-weight-updated"),i.offsetWidth,i.classList.add("sticky-weight-updated")}function w(t){return t===0?"0":Math.abs(t)>=1e3?t.toLocaleString(void 0,{maximumFractionDigits:2}):Math.abs(t)>=1?t.toFixed(2):Math.abs(t)>=.001?t.toFixed(4):t.toExponential(3)}function z(){const t=M.flatMap(n=>n.shapes).find(n=>n.id===s),l=I[s].map(n=>{const i=d.querySelector(`[data-field="${n.id}"]`),r=d.querySelector(`[data-field-unit="${n.id}"]`).value;return`${n.label}: ${i.value} ${r}`}).join(`
`),a=`Material: ${document.getElementById("materialResult").textContent}
Shape: ${t.label}
${l}
Weight: ${document.getElementById("totalWeight").textContent}
Unit Weight: ${document.getElementById("unitWeight").textContent}
Volume: ${document.getElementById("volumeResult").textContent}
Density: ${document.getElementById("densityUsed").textContent}`;navigator.clipboard.writeText(a).then(()=>{const n=document.getElementById("copyBtn");n.textContent="✓ Copied",setTimeout(()=>n.textContent="Copy Results",2e3)})}document.getElementById("mobileStickyBar").addEventListener("click",()=>{document.getElementById("totalWeight")?.scrollIntoView({behavior:"smooth",block:"center"})});L();
