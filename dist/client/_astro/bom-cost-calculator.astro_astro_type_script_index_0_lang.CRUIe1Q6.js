globalThis.process??={},globalThis.process.env??={};import{a as e,i as t,t as n}from"./result-actions._O7QkYLk.js";import{a as r,i,n as a,o,r as s,t as c}from"./bom-cost.CrGhC3OU.js";var l=document.getElementById(`app`),u=null,d=100,f=[{name:``,partNumber:``,description:``,quantityPerUnit:0,uom:`pcs`,unitCost:0,scrapYieldMode:`scrap`,scrapYieldPercent:0}],p=!1,m=!1,h=!1,g=!1,_=[],v=[],y=`₹`;function b(){return`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5">
        <h2 class="text-sm font-semibold mb-3">Production Quantity</h2>
        <div class="flex flex-wrap gap-2 mb-3">
          ${[1,10,100,1e3,1e4].map(e=>`<button type="button" data-qty="${e}" class="qty-btn px-3 py-1.5 text-sm rounded-lg border transition-colors ${d===e?`bg-primary/10 border-primary text-primary`:`border-border hover:border-primary hover:text-primary`}">${e.toLocaleString()}</button>`).join(``)}
        </div>
        <div class="flex items-center gap-2">
          <input id="prodQty" type="number" min="1" step="1" value="${d}" class="w-32 bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Production quantity" />
          <span class="text-sm text-text-muted">pcs</span>
        </div>
      </div>`}function x(e,t){let n=c.map(e=>`<option value="${e}" ${t.uom===e?`selected`:``}>${e}</option>`).join(``),r=`<option value="scrap" ${t.scrapYieldMode===`scrap`?`selected`:``}>Scrap %</option><option value="yield" ${t.scrapYieldMode===`yield`?`selected`:``}>Yield %</option>`;return`<div class="bom-row bg-surface border border-border rounded-xl p-4 space-y-3" data-idx="${e}">
        <div class="flex flex-col xs:flex-row gap-2">
          <div class="flex-1 min-w-0">
            <label class="block text-xs text-text-muted mb-1">Component *</label>
            <input type="text" data-field="name" value="${t.name}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. Sheet Metal" aria-label="Component name" />
          </div>
          <div class="w-full xs:w-32 min-w-0">
            <label class="block text-xs text-text-muted mb-1">Part No.</label>
            <input type="text" data-field="partNumber" value="${t.partNumber||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="Optional" aria-label="Part number" />
          </div>
        </div>
        <div class="flex flex-col xs:flex-row gap-2">
          <div class="flex-1 min-w-0">
            <label class="block text-xs text-text-muted mb-1">Qty / Unit *</label>
            <input type="number" step="any" min="0" data-field="quantityPerUnit" value="${t.quantityPerUnit||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. 2.5" aria-label="Quantity per unit" />
          </div>
          <div class="w-full xs:w-24 min-w-0">
            <label class="block text-xs text-text-muted mb-1">UOM *</label>
            <select data-field="uom" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Unit of measure">${n}</select>
          </div>
          <div class="flex-1 min-w-0">
            <label class="block text-xs text-text-muted mb-1">Unit Cost (${y}) *</label>
            <input type="number" step="any" min="0" data-field="unitCost" value="${t.unitCost||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. 75" aria-label="Unit cost" />
          </div>
        </div>
        <div class="flex flex-col xs:flex-row gap-2 items-end">
          <div class="w-full xs:w-28 min-w-0">
            <label class="block text-xs text-text-muted mb-1">Adjustment</label>
            <select data-field="scrapYieldMode" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Scrap or yield mode">${r}</select>
          </div>
          <div class="w-full xs:w-24 min-w-0">
            <label class="block text-xs text-text-muted mb-1">%</label>
            <input type="number" step="any" min="0" max="99.99" data-field="scrapYieldPercent" value="${t.scrapYieldPercent||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Scrap or yield percent" />
          </div>
          <button type="button" data-remove="${e}" class="text-sm text-danger hover:text-danger/80 transition-colors px-2 py-2 shrink-0" aria-label="Remove component" ${f.length<=1?`disabled style="opacity:0.3;cursor:not-allowed"`:``}>✕ Remove</button>
        </div>
      </div>`}function S(){return`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">BOM Components</h2>
          <button type="button" id="addCompBtn" class="text-sm text-primary hover:text-primary-hover transition-colors font-medium">+ Add Component</button>
        </div>
        <p class="text-xs text-text-muted">Enter expected process/material loss per component. The calculator adjusts required input quantity to produce the required good quantity.</p>
        <div id="bomRows" class="space-y-3">
          ${f.map((e,t)=>x(t,e)).join(``)}
        </div>
      </div>`}function C(){return p?`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Manufacturing Costs</h2>
          <button type="button" id="toggleMfg" class="text-xs text-text-muted hover:text-primary transition-colors">− Collapse</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-2">
            <p class="text-xs font-medium text-text-muted uppercase tracking-wide">Direct Labour</p>
            <div class="flex gap-2">
              <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Hours/Unit</label><input id="labourHours" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Labour hours per unit" /></div>
              <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Rate/Hr (${y})</label><input id="labourRate" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Labour rate per hour" /></div>
            </div>
          </div>
          <div class="space-y-2">
            <p class="text-xs font-medium text-text-muted uppercase tracking-wide">Machine Cost</p>
            <div class="flex gap-2">
              <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Hours/Unit</label><input id="machineHours" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Machine hours per unit" /></div>
              <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Rate/Hr (${y})</label><input id="machineRate" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Machine rate per hour" /></div>
            </div>
          </div>
        </div>
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-text-muted uppercase tracking-wide">Outside Processing</p>
            <button type="button" id="addOpBtn" class="text-xs text-primary hover:text-primary-hover font-medium">+ Add Process</button>
          </div>
          <div id="opRows" class="space-y-2">${_.map((e,t)=>`<div class="flex flex-col xs:flex-row gap-2 items-end" data-op-idx="${t}">
        <div class="flex-1 min-w-0"><label class="block text-xs text-text-muted mb-1">Process</label><input type="text" data-op-field="name" value="${e.name}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. Plating" aria-label="Process name" /></div>
        <div class="w-full xs:w-32 min-w-0"><label class="block text-xs text-text-muted mb-1">Cost/Unit (${y})</label><input type="number" step="any" min="0" data-op-field="costPerUnit" value="${e.costPerUnit||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Cost per unit" /></div>
        <button type="button" data-remove-op="${t}" class="text-sm text-danger hover:text-danger/80 px-2 py-2 shrink-0" aria-label="Remove process">✕</button>
      </div>`).join(``)}</div>
        </div>
        <div class="space-y-2">
          <p class="text-xs font-medium text-text-muted uppercase tracking-wide">Tooling / Consumables</p>
          <div class="flex flex-col xs:flex-row gap-2">
            <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Tooling Cost (${y})</label><input id="toolingCost" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. 50000" aria-label="Tooling cost" /></div>
            <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Amortization Qty</label><input id="toolingQty" type="number" step="1" min="1" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. 10000" aria-label="Tooling amortization quantity" /></div>
          </div>
        </div>
      </div>`:`<button type="button" id="toggleMfg" class="w-full py-3 text-sm font-medium border border-border rounded-xl hover:border-primary hover:text-primary transition-colors">+ Manufacturing Costs (Labour, Machine, Outside Processing, Tooling)</button>`}function w(){return m?`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Manufacturing Overhead</h2>
          <button type="button" id="toggleOverhead" class="text-xs text-text-muted hover:text-primary transition-colors">− Collapse</button>
        </div>
        <div class="flex flex-col xs:flex-row gap-2">
          <div class="w-full xs:w-36"><label class="block text-xs text-text-muted mb-1">Method</label><select id="ohMethod" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Overhead method"><option value="per-unit">Per Unit (${y})</option><option value="percentage">Percentage (%)</option></select></div>
          <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Value</label><input id="ohValue" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Overhead value" /></div>
          <div class="w-full xs:w-44" id="ohBaseWrap"><label class="block text-xs text-text-muted mb-1">Base (for %)</label><select id="ohBase" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Overhead base"><option value="material">Material Cost</option><option value="labour">Labour Cost</option><option value="machine">Machine Cost</option><option value="direct-manufacturing">Direct Mfg Cost</option></select></div>
        </div>
        <p class="text-xs text-text-muted">For percentage method, overhead is calculated as a % of the selected cost base.</p>
      </div>`:`<button type="button" id="toggleOverhead" class="w-full py-3 text-sm font-medium border border-border rounded-xl hover:border-primary hover:text-primary transition-colors">+ Overhead</button>`}function T(){return h?`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Additional Costs</h2>
          <button type="button" id="addAcBtn" class="text-xs text-primary hover:text-primary-hover font-medium">+ Add Cost</button>
        </div>
        <div id="acRows" class="space-y-2">${v.map((e,t)=>`<div class="flex flex-col xs:flex-row gap-2 items-end" data-ac-idx="${t}">
        <div class="flex-1 min-w-0"><label class="block text-xs text-text-muted mb-1">Name</label><input type="text" data-ac-field="name" value="${e.name}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. Freight" aria-label="Cost name" /></div>
        <div class="w-full xs:w-32 min-w-0"><label class="block text-xs text-text-muted mb-1">Cost/Unit (${y})</label><input type="number" step="any" min="0" data-ac-field="costPerUnit" value="${e.costPerUnit||``}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="0" aria-label="Cost per unit" /></div>
        <button type="button" data-remove-ac="${t}" class="text-sm text-danger hover:text-danger/80 px-2 py-2 shrink-0" aria-label="Remove cost">✕</button>
      </div>`).join(``)}</div>
        <button type="button" id="toggleAdditional" class="text-xs text-text-muted hover:text-primary transition-colors">− Collapse</button>
      </div>`:`<button type="button" id="toggleAdditional" class="w-full py-3 text-sm font-medium border border-border rounded-xl hover:border-primary hover:text-primary transition-colors">+ Additional Costs (Freight, Packaging, Inspection)</button>`}function E(){return g?`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Pricing & Margin</h2>
          <button type="button" id="togglePricing" class="text-xs text-text-muted hover:text-primary transition-colors">− Collapse</button>
        </div>
        <div class="flex flex-col xs:flex-row gap-2">
          <div class="w-full xs:w-40"><label class="block text-xs text-text-muted mb-1">Method</label><select id="pricingMethod" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" aria-label="Pricing method"><option value="margin">Gross Margin %</option><option value="markup">Markup %</option></select></div>
          <div class="flex-1"><label class="block text-xs text-text-muted mb-1">Percentage (%)</label><input id="pricingPercent" type="number" step="any" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary" placeholder="e.g. 25" aria-label="Pricing percentage" /></div>
        </div>
        <p class="text-xs text-text-muted">Gross Margin: Selling Price = Cost ÷ (1 − Margin%). Markup: Selling Price = Cost × (1 + Markup%).</p>
      </div>`:`<button type="button" id="togglePricing" class="w-full py-3 text-sm font-medium border border-border rounded-xl hover:border-primary hover:text-primary transition-colors">+ Pricing & Margin</button>`}function D(){l.innerHTML=`<div class="max-w-2xl space-y-4">
        ${b()}
        ${S()}
        ${C()}
        ${w()}
        ${T()}
        ${E()}
        <button id="calcBtn" type="button" class="w-full py-3 btn-text bg-primary hover:bg-primary-hover text-white rounded-lg transition-colors">Calculate BOM Cost</button>
        <div id="errorMsg" class="text-sm text-danger hidden"></div>
        <div id="resultCard" class="hidden"></div>
      </div>`,L()}function O(){let e=l.querySelectorAll(`.bom-row`);f=Array.from(e).map(e=>({name:e.querySelector(`[data-field="name"]`)?.value||``,partNumber:e.querySelector(`[data-field="partNumber"]`)?.value||``,description:``,quantityPerUnit:parseFloat(e.querySelector(`[data-field="quantityPerUnit"]`)?.value)||0,uom:e.querySelector(`[data-field="uom"]`)?.value||`pcs`,unitCost:parseFloat(e.querySelector(`[data-field="unitCost"]`)?.value)||0,scrapYieldMode:e.querySelector(`[data-field="scrapYieldMode"]`)?.value||`scrap`,scrapYieldPercent:parseFloat(e.querySelector(`[data-field="scrapYieldPercent"]`)?.value)||0}))}function k(){let e=l.querySelectorAll(`[data-op-idx]`);_=Array.from(e).map(e=>({name:e.querySelector(`[data-op-field="name"]`)?.value||``,costPerUnit:parseFloat(e.querySelector(`[data-op-field="costPerUnit"]`)?.value)||0}))}function A(){let e=l.querySelectorAll(`[data-ac-idx]`);v=Array.from(e).map(e=>({name:e.querySelector(`[data-ac-field="name"]`)?.value||``,costPerUnit:parseFloat(e.querySelector(`[data-ac-field="costPerUnit"]`)?.value)||0}))}function j(e){return parseFloat(document.getElementById(e)?.value)||0}function M(e){return document.getElementById(e)?.value||``}function N(){O(),k(),A();let t={productionQuantity:d,components:f},n=j(`labourHours`),r=j(`labourRate`);n>0&&r>0&&(t.labour={hoursPerUnit:n,ratePerHour:r});let i=j(`machineHours`),s=j(`machineRate`);i>0&&s>0&&(t.machine={hoursPerUnit:i,ratePerHour:s});let c=_.filter(e=>e.name&&e.costPerUnit>0);c.length>0&&(t.outsideProcesses=c);let l=j(`toolingCost`),u=j(`toolingQty`);if(l>0&&u>0&&(t.tooling={toolingCost:l,amortizationQuantity:u}),m){let e=j(`ohValue`);if(e>0){let n=M(`ohMethod`),r=M(`ohBase`);t.overhead={method:n,value:e,base:n===`percentage`?r:void 0}}}let p=v.filter(e=>e.name&&e.costPerUnit>0);if(p.length>0&&(t.additionalCosts=p),g){let e=j(`pricingPercent`);e>0&&(t.pricing={method:M(`pricingMethod`),percent:e})}let h=o(t),y=document.getElementById(`errorMsg`);if(h){y.textContent=h.message,y.classList.remove(`hidden`),document.getElementById(`resultCard`).classList.add(`hidden`);return}y.classList.add(`hidden`);let b=a(t);e(),F(b)}function P(e,t,n=!1){return`<div class="flex justify-between items-baseline gap-3 py-2 ${n?`border-b border-border`:``}">
        <span class="text-sm text-text-muted min-w-0 overflow-wrap-anywhere">${e}</span>
        <span class="text-sm font-semibold shrink-0 ${n?`text-primary text-base`:`text-text`}">${t}</span>
      </div>`}function F(e){let a=document.getElementById(`resultCard`),o=`<div class="bg-surface-card border border-border rounded-xl p-5 sm:p-6 result-fade-in space-y-4">
        <h2 class="text-sm font-semibold">Results</h2>`;if(o+=`<div class="text-center py-3 border-b border-border">
        <p class="text-xs text-text-muted uppercase tracking-wide mb-1">Total Cost per Unit</p>
        <p class="text-xl font-bold text-primary">${y}${s(e.totalCostPerUnit)}</p>
      </div>`,o+=P(`Material Cost / Unit`,`${y}${s(e.materialCostPerUnit)}`),o+=P(`Total Material Cost`,`${y}${s(e.totalMaterialCost)}`),e.labourCostPerUnit>0&&(o+=P(`Labour Cost / Unit`,`${y}${s(e.labourCostPerUnit)}`)),e.machineCostPerUnit>0&&(o+=P(`Machine Cost / Unit`,`${y}${s(e.machineCostPerUnit)}`)),e.outsideProcessingCostPerUnit>0&&(o+=P(`Outside Processing / Unit`,`${y}${s(e.outsideProcessingCostPerUnit)}`)),e.toolingCostPerUnit>0&&(o+=P(`Tooling Cost / Unit`,`${y}${s(e.toolingCostPerUnit)}`)),e.overheadCostPerUnit>0&&(o+=P(`Overhead / Unit`,`${y}${s(e.overheadCostPerUnit)}`)),e.additionalCostPerUnit>0&&(o+=P(`Additional Costs / Unit`,`${y}${s(e.additionalCostPerUnit)}`)),o+=P(`Total Cost / Unit`,`${y}${s(e.totalCostPerUnit)}`,!0),o+=P(`Production Quantity`,`${e.productionQuantity.toLocaleString(`en-IN`)} pcs`),o+=P(`Total Production Cost`,`${y}${s(e.totalProductionCost)}`,!0),e.breakdown.length>1){o+=`<div class="pt-3 border-t border-border">
          <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-2">Cost Breakdown</p>
          <div class="space-y-2">`;for(let t of e.breakdown)o+=`<div>
            <div class="flex justify-between text-xs mb-0.5">
              <span class="text-text-muted">${t.category}</span>
              <span class="text-text">${y}${s(t.amount)} <span class="text-text-muted">(${i(t.percentage)})</span></span>
            </div>
            <div class="w-full bg-border/50 rounded-full h-1.5"><div class="bg-primary rounded-full h-1.5" style="width:${Math.min(t.percentage,100)}%"></div></div>
          </div>`;o+=`</div></div>`}if(e.pricing){let t=e.pricing;o+=`<div class="pt-3 border-t border-border">
          <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-2">Pricing (${t.method===`margin`?`Gross Margin`:`Markup`} ${i(t.percent)})</p>`,o+=P(`Selling Price / Unit`,`${y}${s(t.sellingPricePerUnit)}`,!0),o+=P(`Total Sales Value`,`${y}${s(t.totalSalesValue)}`),o+=P(`Gross Profit / Unit`,`${y}${s(t.grossProfitPerUnit)}`),o+=P(`Total Gross Profit`,`${y}${s(t.totalGrossProfit)}`),o+=`</div>`}if(e.lineResults.length>0){o+=`<div class="pt-3 border-t border-border">
          <p class="text-xs font-medium text-text-muted uppercase tracking-wide mb-2">BOM Line Details</p>
          <div class="space-y-1 text-xs">`;for(let t of e.lineResults){let e=t.effectiveScrapPercent>0?` (${i(t.effectiveScrapPercent)} scrap → ${r(t.adjustedQuantity)} ${t.uom})`:``;o+=`<div class="flex justify-between py-1 border-b border-border/50">
            <span class="text-text-muted overflow-wrap-anywhere">${t.name}${e}</span>
            <span class="text-text font-medium shrink-0 ml-2">${y}${s(t.lineCost)}</span>
          </div>`}o+=`</div></div>`}o+=t(),o+=`<button id="csvExportBtn" type="button" class="w-full py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1.5 mt-2">
        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
        <span id="csvExportText">Export CSV</span>
      </button>`,o+=`</div>`,a.innerHTML=o,a.classList.remove(`hidden`);let c=[{label:`Production Quantity`,value:`${e.productionQuantity.toLocaleString(`en-IN`)} pcs`}];for(let t of e.lineResults)c.push({label:`${t.name}`,value:`${r(t.quantityPerUnit)} ${t.uom} × ${y}${s(t.unitCost)}/${t.uom}${t.effectiveScrapPercent>0?` (${i(t.effectiveScrapPercent)} scrap)`:``}`});let l=[{label:`Material Cost / Unit`,value:`${y}${s(e.materialCostPerUnit)}`},{label:`Total Cost / Unit`,value:`${y}${s(e.totalCostPerUnit)}`},{label:`Total Production Cost`,value:`${y}${s(e.totalProductionCost)}`}];e.pricing&&l.push({label:`Selling Price / Unit`,value:`${y}${s(e.pricing.sellingPricePerUnit)}`}),u={calculatorName:`BOM Cost Calculator`,calculatorSlug:`bom-cost-calculator`,inputs:c,results:l,formula:`BOM Cost = Σ(Adjusted Qty × Unit Cost) + Labour + Machine + Overhead`},n(()=>u),document.getElementById(`csvExportBtn`)?.addEventListener(`click`,()=>I(e))}function I(e){let t=[`Component`,`Part Number`,`Description`,`Quantity`,`UOM`,`Unit Cost`,`Scrap %`,`Adjusted Quantity`,`Line Cost`],n=e.lineResults.map(e=>[e.name,e.partNumber||``,e.description||``,e.quantityPerUnit.toString(),e.uom,e.unitCost.toString(),e.effectiveScrapPercent.toString(),e.adjustedQuantity.toFixed(4),e.lineCost.toFixed(2)]),r=[t.join(`,`),...n.map(e=>e.map(e=>`"${e}"`).join(`,`))].join(`
`),i=new Blob([r],{type:`text/csv`}),a=URL.createObjectURL(i),o=document.createElement(`a`);o.href=a,o.download=`bom-cost-export.csv`,o.click(),URL.revokeObjectURL(a);let s=document.getElementById(`csvExportText`);s&&(s.textContent=`✓ Downloaded`,setTimeout(()=>s.textContent=`Export CSV`,2e3))}function L(){l.querySelectorAll(`.qty-btn`).forEach(e=>{e.addEventListener(`click`,()=>{d=parseInt(e.dataset.qty||`100`),D()})}),document.getElementById(`prodQty`)?.addEventListener(`change`,e=>{let t=parseInt(e.target.value);t>0&&(d=t)}),document.getElementById(`addCompBtn`)?.addEventListener(`click`,()=>{O(),f.push({name:``,partNumber:``,description:``,quantityPerUnit:0,uom:`pcs`,unitCost:0,scrapYieldMode:`scrap`,scrapYieldPercent:0}),D()}),l.querySelectorAll(`[data-remove]`).forEach(e=>{e.addEventListener(`click`,()=>{if(f.length<=1)return;O();let t=parseInt(e.dataset.remove||`0`);f.splice(t,1),D()})}),document.getElementById(`toggleMfg`)?.addEventListener(`click`,()=>{p&&k(),p=!p,O(),D()}),document.getElementById(`addOpBtn`)?.addEventListener(`click`,()=>{k(),_.push({name:``,costPerUnit:0}),O(),D()}),l.querySelectorAll(`[data-remove-op]`).forEach(e=>{e.addEventListener(`click`,()=>{k();let t=parseInt(e.dataset.removeOp||`0`);_.splice(t,1),O(),D()})}),document.getElementById(`toggleOverhead`)?.addEventListener(`click`,()=>{m=!m,O(),p&&k(),D()}),document.getElementById(`toggleAdditional`)?.addEventListener(`click`,()=>{h&&A(),h=!h,O(),p&&k(),D()}),document.getElementById(`addAcBtn`)?.addEventListener(`click`,()=>{A(),v.push({name:``,costPerUnit:0}),O(),p&&k(),D()}),l.querySelectorAll(`[data-remove-ac]`).forEach(e=>{e.addEventListener(`click`,()=>{A();let t=parseInt(e.dataset.removeAc||`0`);v.splice(t,1),O(),p&&k(),D()})}),document.getElementById(`togglePricing`)?.addEventListener(`click`,()=>{g=!g,O(),p&&k(),h&&A(),D()}),document.getElementById(`ohMethod`)?.addEventListener(`change`,()=>{let e=document.getElementById(`ohBaseWrap`),t=M(`ohMethod`);e&&(e.style.display=t===`percentage`?``:`none`)});let e=document.getElementById(`ohBaseWrap`);e&&M(`ohMethod`)===`per-unit`&&(e.style.display=`none`),document.getElementById(`calcBtn`)?.addEventListener(`click`,N)}D();