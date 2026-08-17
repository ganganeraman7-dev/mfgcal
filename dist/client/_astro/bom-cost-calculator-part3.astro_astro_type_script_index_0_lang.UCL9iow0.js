globalThis.process??={},globalThis.process.env??={};import{a as e,i as t,t as n}from"./result-actions._O7QkYLk.js";import{a as r,i,n as a,o,r as s,t as c}from"./bom-cost.CrGhC3OU.js";var l=document.getElementById(`app`),u=null,d=100,f=[{name:``,partNumber:``,description:``,quantityPerUnit:1,uom:`pcs`,unitCost:0,scrapYieldMode:`scrap`,scrapYieldPercent:0}],p=[],m=[],h=!1,g=!1,_=!1,v=!1,y=`w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary`,b=`w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary`,x=`text-sm text-primary hover:text-primary-hover transition-colors font-medium`,S=`text-sm text-danger hover:text-danger/80 transition-colors`;function C(e){return parseFloat(document.getElementById(e)?.value)||0}function w(e){return document.getElementById(e)?.value||``}function T(e){return c.map(t=>`<option value="${t}" ${t===e?`selected`:``}>${t}</option>`).join(``)}function E(e,t,n){return`<button type="button" id="${n}" class="w-full flex items-center justify-between px-4 py-3 bg-surface-card border border-border rounded-lg hover:border-border-hover transition-colors">
        <span class="font-medium text-sm">${e}</span>
        <svg class="w-4 h-4 transition-transform ${t?`rotate-180`:``}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
      </button>`}function D(){let e=[1,10,100,1e3,1e4];return`<div class="flex flex-wrap gap-2 mt-2">
        ${e.map(e=>`<button type="button" data-qty="${e}" class="px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${d===e?`bg-primary/10 border-primary text-primary`:`border-border hover:border-primary hover:text-primary`}">${e.toLocaleString(`en-IN`)}</button>`).join(``)}
        <button type="button" data-qty="custom" class="px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${e.includes(d)?`border-border hover:border-primary hover:text-primary`:`bg-primary/10 border-primary text-primary`}">Custom</button>
      </div>`}function O(e,t){return`<tr class="border-b border-border hidden sm:table-row" data-bom-row="${t}">
        <td class="py-2 px-1"><input type="text" data-field="name" data-idx="${t}" value="${e.name}" placeholder="Component name" class="${y} text-sm" /></td>
        <td class="py-2 px-1"><input type="text" data-field="partNumber" data-idx="${t}" value="${e.partNumber||``}" placeholder="Part #" class="${y} text-sm" /></td>
        <td class="py-2 px-1"><input type="number" step="any" min="0" data-field="quantity" data-idx="${t}" value="${e.quantityPerUnit||``}" placeholder="Qty" class="${y} text-sm w-20" /></td>
        <td class="py-2 px-1"><select data-field="uom" data-idx="${t}" class="${b} text-sm w-20">${T(e.uom)}</select></td>
        <td class="py-2 px-1"><input type="number" step="any" min="0" data-field="unitCost" data-idx="${t}" value="${e.unitCost||``}" placeholder="₹" class="${y} text-sm w-24" /></td>
        <td class="py-2 px-1">
          <div class="flex gap-1 items-center">
            <select data-field="scrapMode" data-idx="${t}" class="${b} text-sm w-[70px]"><option value="scrap" ${e.scrapYieldMode===`scrap`?`selected`:``}>Scrap</option><option value="yield" ${e.scrapYieldMode===`yield`?`selected`:``}>Yield</option></select>
            <input type="number" step="any" min="0" max="99.99" data-field="scrapPercent" data-idx="${t}" value="${e.scrapYieldPercent||``}" placeholder="%" class="${y} text-sm w-16" />
          </div>
        </td>
        <td class="py-2 px-1 text-center"><button type="button" data-remove-bom="${t}" class="${S}">✕</button></td>
      </tr>`}function k(e,t){return`<div class="sm:hidden bg-surface-card border border-border rounded-lg p-3 space-y-2" data-bom-card="${t}">
        <div class="flex items-center justify-between">
          <span class="text-xs text-text-muted font-medium">Component ${t+1}</span>
          <button type="button" data-remove-bom="${t}" class="${S}">Remove</button>
        </div>
        <input type="text" data-field="name" data-idx="${t}" value="${e.name}" placeholder="Component name" class="${y} text-sm" />
        <input type="text" data-field="partNumber" data-idx="${t}" value="${e.partNumber||``}" placeholder="Part number" class="${y} text-sm" />
        <div class="flex flex-col xs:flex-row gap-2">
          <input type="number" step="any" min="0" data-field="quantity" data-idx="${t}" value="${e.quantityPerUnit||``}" placeholder="Qty" class="${y} text-sm flex-1" />
          <select data-field="uom" data-idx="${t}" class="${b} text-sm flex-1">${T(e.uom)}</select>
        </div>
        <input type="number" step="any" min="0" data-field="unitCost" data-idx="${t}" value="${e.unitCost||``}" placeholder="Unit cost (₹)" class="${y} text-sm" />
        <div class="flex flex-col xs:flex-row gap-2">
          <select data-field="scrapMode" data-idx="${t}" class="${b} text-sm flex-1"><option value="scrap" ${e.scrapYieldMode===`scrap`?`selected`:``}>Scrap %</option><option value="yield" ${e.scrapYieldMode===`yield`?`selected`:``}>Yield %</option></select>
          <input type="number" step="any" min="0" max="99.99" data-field="scrapPercent" data-idx="${t}" value="${e.scrapYieldPercent||``}" placeholder="%" class="${y} text-sm flex-1" />
        </div>
      </div>`}function A(){l.innerHTML=`
        <div class="max-w-4xl space-y-6">
          <!-- Production Quantity -->
          <div class="bg-surface-card border border-border rounded-xl p-5 sm:p-6">
            <h2 class="heading-2-workspace mb-3">Production Quantity</h2>
            <input id="prodQty" type="number" step="1" min="1" value="${d}" placeholder="Enter production quantity" class="${y}" />
            ${D()}
          </div>

          <!-- BOM Components -->
          <div class="bg-surface-card border border-border rounded-xl p-5 sm:p-6">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-2-workspace">BOM Components</h2>
              <button type="button" id="addBomBtn" class="${x}">+ Add Component</button>
            </div>
            <!-- Desktop Table -->
            <div class="hidden sm:block overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-text-muted text-xs uppercase">
                    <th class="py-2 px-1 text-left font-medium">Name</th>
                    <th class="py-2 px-1 text-left font-medium">Part #</th>
                    <th class="py-2 px-1 text-left font-medium">Qty</th>
                    <th class="py-2 px-1 text-left font-medium">UOM</th>
                    <th class="py-2 px-1 text-left font-medium">Unit Cost</th>
                    <th class="py-2 px-1 text-left font-medium">Scrap/Yield</th>
                    <th class="py-2 px-1 text-center font-medium w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  ${f.map((e,t)=>O(e,t)).join(``)}
                </tbody>
              </table>
            </div>
            <!-- Mobile Cards -->
            <div class="sm:hidden space-y-3">
              ${f.map((e,t)=>k(e,t)).join(``)}
              <button type="button" id="addBomBtnMobile" class="${x} block w-full text-center py-2 border border-dashed border-border rounded-lg">+ Add Component</button>
            </div>
          </div>

          <!-- Manufacturing Costs (collapsible) -->
          <div>
            ${E(`Manufacturing Costs`,h,`toggleMfg`)}
            <div class="${h?``:`hidden`} mt-3 space-y-4 pl-1">
              <!-- Labour -->
              <div class="bg-surface border border-border rounded-lg p-4 space-y-3">
                <h3 class="text-sm font-medium text-text">Labour</h3>
                <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Hours per Unit</label>
                    <input id="labourHours" type="number" step="any" min="0" placeholder="e.g. 0.5" class="${y} text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Rate per Hour (₹)</label>
                    <input id="labourRate" type="number" step="any" min="0" placeholder="e.g. 250" class="${y} text-sm" />
                  </div>
                </div>
              </div>
              <!-- Machine -->
              <div class="bg-surface border border-border rounded-lg p-4 space-y-3">
                <h3 class="text-sm font-medium text-text">Machine</h3>
                <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Hours per Unit</label>
                    <input id="machineHours" type="number" step="any" min="0" placeholder="e.g. 0.25" class="${y} text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Rate per Hour (₹)</label>
                    <input id="machineRate" type="number" step="any" min="0" placeholder="e.g. 500" class="${y} text-sm" />
                  </div>
                </div>
              </div>
              <!-- Outside Processing -->
              <div class="bg-surface border border-border rounded-lg p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-sm font-medium text-text">Outside Processing</h3>
                  <button type="button" id="addOutsideBtn" class="${x}">+ Add</button>
                </div>
                <div id="outsideRows" class="space-y-2">
                  ${p.map((e,t)=>`<div class="flex flex-col xs:flex-row gap-2 items-start xs:items-center" data-outside="${t}">
                    <input type="text" data-field="outsideName" data-idx="${t}" value="${e.name}" placeholder="Process name" class="${y} text-sm flex-1" />
                    <input type="number" step="any" min="0" data-field="outsideCost" data-idx="${t}" value="${e.costPerUnit||``}" placeholder="₹/unit" class="${y} text-sm w-full xs:w-28" />
                    <button type="button" data-remove-outside="${t}" class="${S}">✕</button>
                  </div>`).join(``)}
                </div>
              </div>
              <!-- Tooling -->
              <div class="bg-surface border border-border rounded-lg p-4 space-y-3">
                <h3 class="text-sm font-medium text-text">Tooling / Consumables</h3>
                <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Total Tooling Cost (₹)</label>
                    <input id="toolingCost" type="number" step="any" min="0" placeholder="e.g. 50000" class="${y} text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs text-text-muted mb-1">Amortization Qty</label>
                    <input id="toolingAmortQty" type="number" step="1" min="1" placeholder="e.g. 10000" class="${y} text-sm" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Overhead (collapsible) -->
          <div>
            ${E(`Overhead`,g,`toggleOverhead`)}
            <div class="${g?``:`hidden`} mt-3 bg-surface border border-border rounded-lg p-4 space-y-3">
              <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-text-muted mb-1">Method</label>
                  <select id="overheadMethod" class="${b} text-sm"><option value="per-unit">₹ Per Unit</option><option value="percentage">% of Base</option></select>
                </div>
                <div>
                  <label class="block text-xs text-text-muted mb-1">Value</label>
                  <input id="overheadValue" type="number" step="any" min="0" placeholder="₹/unit or %" class="${y} text-sm" />
                </div>
              </div>
              <div id="overheadBaseWrap">
                <label class="block text-xs text-text-muted mb-1">Percentage Base</label>
                <select id="overheadBase" class="${b} text-sm"><option value="material">Material Cost</option><option value="labour">Labour Cost</option><option value="machine">Machine Cost</option><option value="direct-manufacturing">Total Direct Mfg Cost</option></select>
              </div>
            </div>
          </div>

          <!-- Additional Costs (collapsible) -->
          <div>
            ${E(`Additional Costs`,_,`toggleAdditional`)}
            <div class="${_?``:`hidden`} mt-3 bg-surface border border-border rounded-lg p-4 space-y-3">
              <div id="additionalRows" class="space-y-2">
                ${m.map((e,t)=>`<div class="flex flex-col xs:flex-row gap-2 items-start xs:items-center" data-additional="${t}">
                  <input type="text" data-field="additionalName" data-idx="${t}" value="${e.name}" placeholder="Cost name" class="${y} text-sm flex-1" />
                  <input type="number" step="any" min="0" data-field="additionalCost" data-idx="${t}" value="${e.costPerUnit||``}" placeholder="₹/unit" class="${y} text-sm w-full xs:w-28" />
                  <button type="button" data-remove-additional="${t}" class="${S}">✕</button>
                </div>`).join(``)}
              </div>
              <button type="button" id="addAdditionalBtn" class="${x}">+ Add Cost</button>
            </div>
          </div>

          <!-- Pricing (collapsible) -->
          <div>
            ${E(`Pricing`,v,`togglePricing`)}
            <div class="${v?``:`hidden`} mt-3 bg-surface border border-border rounded-lg p-4 space-y-3">
              <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-text-muted mb-1">Method</label>
                  <select id="pricingMethod" class="${b} text-sm"><option value="margin">Gross Margin %</option><option value="markup">Markup %</option></select>
                </div>
                <div>
                  <label class="block text-xs text-text-muted mb-1">Percentage (%)</label>
                  <input id="pricingPercent" type="number" step="any" min="0" max="99.99" placeholder="e.g. 20" class="${y} text-sm" />
                </div>
              </div>
            </div>
          </div>

          <!-- Calculate Button -->
          <button id="calcBtn" type="button" class="w-full mt-5 py-3 btn-text bg-primary hover:bg-primary-hover text-white rounded-lg transition-colors">Calculate BOM Cost</button>
          <div id="errorMsg" class="mt-3 text-sm text-danger hidden"></div>

          <!-- Result Card -->
          <div id="resultCard" class="hidden">
            <div class="bg-surface-card border border-border rounded-xl p-5 sm:p-6 result-fade-in">
              <h2 class="heading-2-workspace mb-4">Results</h2>
              <div id="resultContent"></div>
              ${t()}
            </div>
          </div>
        </div>
      `,j(),n(()=>u)}function j(){l.querySelectorAll(`[data-qty]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=e.dataset.qty;t===`custom`?document.getElementById(`prodQty`).focus():(d=parseInt(t),document.getElementById(`prodQty`).value=String(d)),l.querySelectorAll(`[data-qty]`).forEach(e=>{let t=e.dataset.qty;e.className=`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${t===String(d)||t===`custom`&&![1,10,100,1e3,1e4].includes(d)?`bg-primary/10 border-primary text-primary`:`border-border hover:border-primary hover:text-primary`}`})})}),document.getElementById(`prodQty`)?.addEventListener(`input`,e=>{d=parseInt(e.target.value)||0});let e=()=>{M(),f.push({name:``,partNumber:``,description:``,quantityPerUnit:1,uom:`pcs`,unitCost:0,scrapYieldMode:`scrap`,scrapYieldPercent:0}),A()};document.getElementById(`addBomBtn`)?.addEventListener(`click`,e),document.getElementById(`addBomBtnMobile`)?.addEventListener(`click`,e),l.querySelectorAll(`[data-remove-bom]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=parseInt(e.dataset.removeBom);f.length>1&&(M(),f.splice(t,1),A())})}),document.getElementById(`addOutsideBtn`)?.addEventListener(`click`,()=>{N(),p.push({name:``,costPerUnit:0}),A()}),l.querySelectorAll(`[data-remove-outside]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=parseInt(e.dataset.removeOutside);N(),p.splice(t,1),A()})}),document.getElementById(`addAdditionalBtn`)?.addEventListener(`click`,()=>{N(),m.push({name:``,costPerUnit:0}),A()}),l.querySelectorAll(`[data-remove-additional]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=parseInt(e.dataset.removeAdditional);N(),m.splice(t,1),A()})}),document.getElementById(`toggleMfg`)?.addEventListener(`click`,()=>{N(),h=!h,A()}),document.getElementById(`toggleOverhead`)?.addEventListener(`click`,()=>{N(),g=!g,A()}),document.getElementById(`toggleAdditional`)?.addEventListener(`click`,()=>{N(),_=!_,A()}),document.getElementById(`togglePricing`)?.addEventListener(`click`,()=>{N(),v=!v,A()}),document.getElementById(`overheadMethod`)?.addEventListener(`change`,()=>{let e=w(`overheadMethod`),t=document.getElementById(`overheadBaseWrap`);t&&(t.style.display=e===`percentage`?``:`none`)});let t=document.getElementById(`overheadBaseWrap`);t&&(t.style.display=w(`overheadMethod`)===`percentage`?``:`none`),document.getElementById(`calcBtn`)?.addEventListener(`click`,z)}function M(){f=f.map((e,t)=>{let n=e=>l.querySelector(`[data-field="${e}"][data-idx="${t}"]`)?.value||``;return{name:n(`name`)||e.name,partNumber:n(`partNumber`)||e.partNumber,description:e.description||``,quantityPerUnit:parseFloat(n(`quantity`))||e.quantityPerUnit,uom:n(`uom`)||e.uom,unitCost:parseFloat(n(`unitCost`))||e.unitCost,scrapYieldMode:n(`scrapMode`)||e.scrapYieldMode,scrapYieldPercent:parseFloat(n(`scrapPercent`))||e.scrapYieldPercent}})}function N(){M(),d=C(`prodQty`)||d,p=p.map((e,t)=>{let n=l.querySelector(`[data-field="outsideName"][data-idx="${t}"]`),r=l.querySelector(`[data-field="outsideCost"][data-idx="${t}"]`);return{name:n?.value||e.name,costPerUnit:parseFloat(r?.value||``)||e.costPerUnit}}),m=m.map((e,t)=>{let n=l.querySelector(`[data-field="additionalName"][data-idx="${t}"]`),r=l.querySelector(`[data-field="additionalCost"][data-idx="${t}"]`);return{name:n?.value||e.name,costPerUnit:parseFloat(r?.value||``)||e.costPerUnit}})}function P(e){let t=document.getElementById(`errorMsg`);t.textContent=e,t.classList.remove(`hidden`)}function F(){document.getElementById(`errorMsg`).classList.add(`hidden`)}function I(e,t,n){return`<div class="flex justify-between items-baseline gap-3 py-2 ${n?`border-b border-border`:``}">
        <span class="text-sm text-text-muted">${e}</span>
        <span class="${n?`text-primary text-xl font-bold`:`text-sm font-semibold text-text`}">${t}</span>
      </div>`}function L(e,t,n){return`<div class="py-1.5">
        <div class="flex justify-between text-xs mb-1">
          <span class="text-text-muted">${e}</span>
          <span class="text-text font-medium">₹${s(t)} (${i(n)})</span>
        </div>
        <div class="w-full h-2 bg-surface rounded-full overflow-hidden">
          <div class="h-full bg-primary/70 rounded-full transition-all" style="width: ${Math.min(n,100)}%"></div>
        </div>
      </div>`}function R(e){let t=[`Component`,`Part Number`,`Description`,`Quantity`,`UOM`,`Unit Cost`,`Scrap %`,`Adjusted Quantity`,`Line Cost`],n=e.lineResults.map(e=>[e.name,e.partNumber||``,e.description||``,e.quantityPerUnit,e.uom,e.unitCost,e.effectiveScrapPercent.toFixed(2),e.adjustedQuantity.toFixed(4),e.lineCost.toFixed(2)]),r=[t.join(`,`),...n.map(e=>e.map(e=>`"${e}"`).join(`,`))].join(`
`),i=new Blob([r],{type:`text/csv`}),a=URL.createObjectURL(i),o=document.createElement(`a`);o.href=a,o.download=`bom-cost-${new Date().toISOString().slice(0,10)}.csv`,o.click(),URL.revokeObjectURL(a)}function z(){F(),N();let t={productionQuantity:d,components:f},n=C(`labourHours`),c=C(`labourRate`);n>0&&c>0&&(t.labour={hoursPerUnit:n,ratePerHour:c});let l=C(`machineHours`),h=C(`machineRate`);if(l>0&&h>0&&(t.machine={hoursPerUnit:l,ratePerHour:h}),p.length>0){let e=p.filter(e=>e.name.trim()!==``&&e.costPerUnit>0);e.length>0&&(t.outsideProcesses=e)}let g=C(`toolingCost`),_=C(`toolingAmortQty`);g>0&&_>0&&(t.tooling={toolingCost:g,amortizationQuantity:_});let v=C(`overheadValue`);if(v>0){let e=w(`overheadMethod`)||`per-unit`,n={method:e,value:v};e===`percentage`&&(n.base=w(`overheadBase`)||`material`),t.overhead=n}if(m.length>0){let e=m.filter(e=>e.name.trim()!==``&&e.costPerUnit>0);e.length>0&&(t.additionalCosts=e)}let y=C(`pricingPercent`);y>0&&(t.pricing={method:w(`pricingMethod`)||`margin`,percent:y});let b=o(t);if(b){P(b.message);return}let x=a(t),S=document.getElementById(`resultCard`),T=document.getElementById(`resultContent`),E=``;E+=I(`Cost per Unit`,`₹${s(x.totalCostPerUnit)}`,!0),E+=I(`Total Production Cost`,`₹${s(x.totalProductionCost)}`,!1),E+=I(`Production Quantity`,r(x.productionQuantity),!1),E+=`<div class="mt-4 pt-3 border-t border-border">
        <p class="text-xs text-text-muted uppercase tracking-wide mb-2">Cost per Unit Breakdown</p>`,E+=I(`Material`,`₹${s(x.materialCostPerUnit)}`,!1),x.labourCostPerUnit>0&&(E+=I(`Labour`,`₹${s(x.labourCostPerUnit)}`,!1)),x.machineCostPerUnit>0&&(E+=I(`Machine`,`₹${s(x.machineCostPerUnit)}`,!1)),x.outsideProcessingCostPerUnit>0&&(E+=I(`Outside Processing`,`₹${s(x.outsideProcessingCostPerUnit)}`,!1)),x.toolingCostPerUnit>0&&(E+=I(`Tooling`,`₹${s(x.toolingCostPerUnit)}`,!1)),x.overheadCostPerUnit>0&&(E+=I(`Overhead`,`₹${s(x.overheadCostPerUnit)}`,!1)),x.additionalCostPerUnit>0&&(E+=I(`Additional Costs`,`₹${s(x.additionalCostPerUnit)}`,!1)),E+=`</div>`,x.breakdown.length>0&&(E+=`<div class="mt-4 pt-3 border-t border-border">
          <p class="text-xs text-text-muted uppercase tracking-wide mb-2">Cost Distribution</p>`,x.breakdown.forEach(e=>{E+=L(e.category,e.amount,e.percentage)}),E+=`</div>`),x.pricing&&(E+=`<div class="mt-4 pt-3 border-t border-border">
          <p class="text-xs text-text-muted uppercase tracking-wide mb-2">Pricing (${x.pricing.method===`margin`?`Gross Margin`:`Markup`} ${i(x.pricing.percent)})</p>`,E+=I(`Selling Price / Unit`,`₹${s(x.pricing.sellingPricePerUnit)}`,!0),E+=I(`Total Sales Value`,`₹${s(x.pricing.totalSalesValue)}`,!1),E+=I(`Gross Profit / Unit`,`₹${s(x.pricing.grossProfitPerUnit)}`,!1),E+=I(`Total Gross Profit`,`₹${s(x.pricing.totalGrossProfit)}`,!1),E+=`</div>`),E+=`<div class="mt-4 pt-3 border-t border-border">
        <button type="button" id="exportCsvBtn" class="text-sm font-medium text-primary hover:text-primary-hover transition-colors flex items-center gap-1.5">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Export BOM as CSV
        </button>
      </div>`,T.innerHTML=E,S.classList.remove(`hidden`),document.getElementById(`exportCsvBtn`)?.addEventListener(`click`,()=>R(x));let D=[{label:`Production Quantity`,value:r(x.productionQuantity)},{label:`BOM Components`,value:`${x.lineResults.length} items`},{label:`Material Cost/Unit`,value:`₹${s(x.materialCostPerUnit)}`}];x.labourCostPerUnit>0&&D.push({label:`Labour Cost/Unit`,value:`₹${s(x.labourCostPerUnit)}`}),x.machineCostPerUnit>0&&D.push({label:`Machine Cost/Unit`,value:`₹${s(x.machineCostPerUnit)}`});let O=[{label:`Cost per Unit`,value:`₹${s(x.totalCostPerUnit)}`},{label:`Total Production Cost`,value:`₹${s(x.totalProductionCost)}`}];x.pricing&&(O.push({label:`Selling Price/Unit`,value:`₹${s(x.pricing.sellingPricePerUnit)}`}),O.push({label:`Gross Profit/Unit`,value:`₹${s(x.pricing.grossProfitPerUnit)}`})),u={calculatorName:`BOM Cost Calculator`,calculatorSlug:`bom-cost-calculator`,inputs:D,results:O,formula:`Total Cost = Material + Labour + Machine + Outside Processing + Tooling + Overhead + Additional Costs`},e()}A();