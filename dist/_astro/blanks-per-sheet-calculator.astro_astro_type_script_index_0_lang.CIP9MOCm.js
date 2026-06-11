import{c as z}from"./material-dropdown.aTjvk9ij.js";import{c as N,d as Y}from"./result-actions.CPR9_k4l.js";const F=document.getElementById("app");F.innerHTML=`
      <div class="grid lg:grid-cols-[380px_1fr] gap-8">
        <!-- Inputs Panel -->
        <div class="space-y-6">
          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="heading-3-label">Sheet Details</h2>
            <div class="space-y-3">
              <label for="sheetL" class="block"><span class="text-sm text-text-muted">Sheet Length (mm)</span>
                <input id="sheetL" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 2500" />
              </label>
              <label for="sheetW" class="block"><span class="text-sm text-text-muted">Sheet Width (mm)</span>
                <input id="sheetW" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" />
              </label>
              <label for="thickness" class="block"><span class="text-sm text-text-muted">Thickness (mm)</span>
                <input id="thickness" type="number" step="0.1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" />
              </label>
            </div>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="heading-3-label">Blank Details</h2>
            <div class="space-y-3">
              <label for="blankL" class="block"><span class="text-sm text-text-muted">Blank Length (mm)</span>
                <input id="blankL" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 300" />
              </label>
              <label for="blankW" class="block"><span class="text-sm text-text-muted">Blank Width (mm)</span>
                <input id="blankW" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 200" />
              </label>
            </div>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="heading-3-label">Material</h2>
            <div id="matDropdown"></div>
          </div>

          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-medium py-3 rounded-lg transition-colors">Calculate</button>
        </div>

        <!-- Results Panel -->
        <div id="results" class="hidden space-y-8"></div>
      </div>
    `;const W=n=>document.getElementById(n),C=z({container:document.getElementById("matDropdown"),onSelect:()=>{}});function j(n,f,o,l,k,M){const d=Math.floor(n/o),r=Math.floor(f/l),s=d*r,g=n-d*o,P=f,p=d*o,h=f-r*l,v=Math.floor(g/o)*Math.floor(P/l),S=Math.floor(g/l)*Math.floor(P/o),$=Math.max(v,S),u=S>v,t=Math.floor(p/o)*Math.floor(h/l),c=Math.floor(p/l)*Math.floor(h/o),B=Math.max(t,c),i=c>t,x=s+$+B,e=[];if(g>0)if($>0){const w=u?l:o,E=u?o:l,q=Math.floor(g/w),H=Math.floor(P/E),D=q*w,O=H*E,R=g-D,T=f-O;R>0&&e.push({label:"Right Side Piece",length:R,width:O,qty:1}),T>0&&e.push({label:"Right Bottom Strip",length:g,width:T,qty:1})}else e.push({label:"Right Strip",length:g,width:f,qty:1});if(h>0)if(B>0){const w=i?l:o,E=i?o:l,q=Math.floor(p/w),H=Math.floor(h/E),D=q*w,O=H*E,R=p-D,T=h-O;T>0&&e.push({label:"Bottom Strip",length:p,width:T,qty:1}),R>0&&e.push({label:"Bottom End Piece",length:R,width:O,qty:1})}else e.push({label:"Bottom Strip",length:p,width:h,qty:1});const b=n*f*k/1e9*M,m=o*l*k/1e9*M,A=x*m,I=b-A,a=A/b*100,y=100-a;return{totalBlanks:x,primaryBlanks:s,rightBlanks:$,bottomBlanks:B,sheetWeight:b,blankWeight:m,outputWeight:A,scrapWeight:I,yieldPct:a,scrapPct:y,scrapPieces:e,layout:{along:d,across:r,blankL:o,blankW:l,rightW:g,rightH:P,bottomW:p,bottomH:h,rightBlanks:$,bottomBlanks:B,rightRotated:u,bottomRotated:i}}}W("calcBtn").addEventListener("click",()=>{const n=+W("sheetL").value,f=+W("sheetW").value,o=+W("thickness").value,l=+W("blankL").value,k=+W("blankW").value,M=C.getName();let d=C.getDensity();if(!n||!f||!o||!l||!k||!d){alert("Please fill in all fields.");return}const r=j(n,f,l,k,o,d),s=j(n,f,k,l,o,d),g=a=>a.reduce((y,w)=>Math.max(y,w.length*w.width),0),P=a=>a.length?a.reduce((y,w)=>w.length*w.width>y.length*y.width?w:y,a[0]):{length:0,width:0},p=r.scrapPieces.length,h=s.scrapPieces.length,v=g(r.scrapPieces),S=g(s.scrapPieces),$=P(r.scrapPieces),u=P(s.scrapPieces);r.yieldPct===s.yieldPct&&(p<h||h<p||Math.max($.length,$.width)>Math.max(u.length,u.width)||Math.max(u.length,u.width)>Math.max($.length,$.width));let t="TIE",c="Both layouts are equivalent.";r.yieldPct>s.yieldPct?(t="A",c="Option A provides better material utilization."):s.yieldPct>r.yieldPct?(t="B",c="Option B provides better material utilization."):r.scrapPct<s.scrapPct?(t="A",c="Option A produces less scrap."):s.scrapPct<r.scrapPct?(t="B",c="Option B produces less scrap."):r.totalBlanks>s.totalBlanks?(t="A",c="Option A produces more blanks."):s.totalBlanks>r.totalBlanks?(t="B",c="Option B produces more blanks."):p<h?(t="A",c="Option A generates fewer scrap pieces and better scrap recovery."):h<p?(t="B",c="Option B generates fewer scrap pieces and better scrap recovery."):v>S?(t="A",c="Option A produces larger reusable remnants."):S>v&&(t="B",c="Option B produces larger reusable remnants.");const B=t==="TIE"?"":(t==="A"||t==="B")&&(p!==h||v!==S)&&r.yieldPct===s.yieldPct&&r.totalBlanks===s.totalBlanks?" — Better Scrap Recovery":"",i=t==="B"?s:r,x=W("results");x.classList.remove("hidden"),x.classList.remove("result-fade-in"),x.offsetWidth,x.classList.add("result-fade-in"),setTimeout(()=>x.scrollIntoView({behavior:"smooth",block:"nearest"}),50);const e=(a,y=2)=>a.toFixed(y),b=(a,y)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="heading-3-label mb-3">${a}</h3>${y}</div>`,m=(a,y)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${a}</span><span class="font-medium text-sm">${y}</span></div>`,A=t==="TIE"?`<div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">⭐</span>
            <div>
              <p class="font-semibold text-blue-400">Both Layouts Are Equally Efficient</p>
              <p class="text-sm text-text-muted mt-1">${c}</p>
            </div>
          </div>`:`<div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">✅</span>
            <div>
              <p class="font-semibold text-success">Recommended: Option ${t}${B}</p>
              <p class="text-sm text-text-muted mt-1">${c}</p>
            </div>
          </div>`;x.innerHTML=`
        ${A}

        <div class="grid sm:grid-cols-2 gap-4">
          ${b("Production Summary",`
            ${m("Recommended Layout",t==="TIE"?"Equal Efficiency":`Option ${t}`)}
            ${m("Total Blanks",`<span class="result-updated">${i.totalBlanks}</span>`)}
          `)}
          ${b("Yield Analysis",`
            ${m("Material Utilization",`${e(i.yieldPct)}%`)}
            ${m("Scrap",`${e(i.scrapPct)}%`)}
          `)}
          ${b("Weight Analysis",`
            ${m("Input Weight",`${e(i.sheetWeight)} kg`)}
            ${m("Output Weight",`${e(i.outputWeight)} kg`)}
            ${m("Scrap Weight",`${e(i.scrapWeight)} kg`)}
            ${m("Blank Weight",`${e(i.blankWeight,4)} kg`)}
          `)}
          ${b("Scrap Geometry",`
            ${m("Scrap Pieces — A",`${p}`)}
            ${m("Scrap Pieces — B",`${h}`)}
            ${m("Largest Scrap — A",`${v>0?e(v/1e6,4)+" m²":"—"}`)}
            ${m("Largest Scrap — B",`${S>0?e(S/1e6,4)+" m²":"—"}`)}
          `)}
          ${b("Scrap Pieces — Option A",`
            ${r.scrapPieces.map(a=>m(`${a.label} (×${a.qty})`,`${e(a.length,1)} × ${e(a.width,1)} mm`)).join("")}
            ${r.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${b("Scrap Pieces — Option B",`
            ${s.scrapPieces.map(a=>m(`${a.label} (×${a.qty})`,`${e(a.length,1)} × ${e(a.width,1)} mm`)).join("")}
            ${s.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
        </div>

        <div class="bg-surface-card border border-border rounded-xl p-5">
          <h3 class="heading-3-label mb-4">Option Comparison</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="border-b border-border text-left text-text-muted">
                <th class="py-2 pr-4">Metric</th><th class="py-2 pr-4">Option A</th><th class="py-2">Option B</th>
              </tr></thead>
              <tbody>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${t==="A"?"text-success font-semibold":""}">${r.totalBlanks}</td><td class="py-2 ${t==="B"?"text-success font-semibold":""}">${s.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${t==="A"?"text-success font-semibold":""}">${e(r.yieldPct)}%</td><td class="py-2 ${t==="B"?"text-success font-semibold":""}">${e(s.yieldPct)}%</td></tr>                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${e(r.scrapPct)}%</td><td class="py-2">${e(s.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${e(r.scrapWeight)} kg</td><td class="py-2">${e(s.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${t==="A"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option A ${t==="A"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,f,r.layout.blankL,r.layout.blankW,r.layout.along,r.layout.across,r.layout)}</div>
          </div>
          <div class="bg-surface-card border ${t==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option B ${t==="B"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,f,s.layout.blankL,s.layout.blankW,s.layout.along,s.layout.across,s.layout)}</div>
          </div>
        </div>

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
      `;const I={calculatorName:"Blanks Per Sheet Calculator",calculatorSlug:"blanks-per-sheet-calculator",inputs:[{label:"Sheet Size",value:`${n} × ${f} mm`},{label:"Thickness",value:`${o} mm`},{label:"Blank Size",value:`${l} × ${k} mm`},{label:"Material",value:M}],results:[{label:"Recommended",value:t==="TIE"?"Both Equal":`Option ${t}`},{label:"Total Blanks",value:String(i.totalBlanks)},{label:"Material Utilization",value:`${e(i.yieldPct)}%`},{label:"Scrap",value:`${e(i.scrapPct)}%`},{label:"Sheet Weight",value:`${e(i.sheetWeight)} kg`},{label:"Output Weight",value:`${e(i.outputWeight)} kg`},{label:"Scrap Weight",value:`${e(i.scrapWeight)} kg`}]};document.getElementById("copyBtn").addEventListener("click",()=>N(I)),document.getElementById("pdfBtn").addEventListener("click",()=>Y(I))});function L(n,f,o,l,k,M,d){const s=f/n*100,g=o/n*100,P=l/n*100;let p="";for(let u=0;u<k;u++)for(let t=0;t<M;t++)p+=`<rect x="${u*g}" y="${t*P}" width="${g}" height="${P}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const h=k*g;if(d.rightBlanks>0){const u=d.rightRotated?l:o,t=d.rightRotated?o:l,c=u/n*100,B=t/n*100,i=Math.floor(d.rightW/u),x=Math.floor(d.rightH/t);for(let e=0;e<i;e++)for(let b=0;b<x;b++)p+=`<rect x="${h+e*c}" y="${b*B}" width="${c}" height="${B}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const v=M*P;if(d.bottomBlanks>0){const u=d.bottomRotated?l:o,t=d.bottomRotated?o:l,c=u/n*100,B=t/n*100,i=Math.floor(d.bottomW/u),x=Math.floor(d.bottomH/t);for(let e=0;e<i;e++)for(let b=0;b<x;b++)p+=`<rect x="${e*c}" y="${v+b*B}" width="${c}" height="${B}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const S=100-h,$=s-v;return`<svg viewBox="0 0 100 ${s}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${s}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${p}
        ${S>.5?`<rect x="${h}" y="0" width="${S}" height="${s}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${$>.5?`<rect x="0" y="${v}" width="${k*g}" height="${$}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
