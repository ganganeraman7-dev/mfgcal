import{c as z}from"./material-dropdown.aTjvk9ij.js";import{c as N,d as Y}from"./result-actions.CPR9_k4l.js";const F=document.getElementById("app");F.innerHTML=`
      <div class="grid lg:grid-cols-[380px_1fr] gap-8">
        <!-- Inputs Panel -->
        <div class="space-y-6">
          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Sheet Details</h2>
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
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Blank Details</h2>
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
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Material</h2>
            <div id="matDropdown"></div>
          </div>

          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-medium py-3 rounded-lg transition-colors">Calculate</button>
        </div>

        <!-- Results Panel -->
        <div id="results" class="hidden space-y-8"></div>
      </div>
    `;const W=d=>document.getElementById(d),C=z({container:document.getElementById("matDropdown"),onSelect:()=>{}});function j(d,f,o,l,k,M){const n=Math.floor(d/o),r=Math.floor(f/l),s=n*r,g=d-n*o,P=f,p=n*o,u=f-r*l,v=Math.floor(g/o)*Math.floor(P/l),S=Math.floor(g/l)*Math.floor(P/o),$=Math.max(v,S),h=S>v,t=Math.floor(p/o)*Math.floor(u/l),c=Math.floor(p/l)*Math.floor(u/o),B=Math.max(t,c),i=c>t,x=s+$+B,e=[];if(g>0)if($>0){const w=h?l:o,E=h?o:l,q=Math.floor(g/w),H=Math.floor(P/E),D=q*w,O=H*E,R=g-D,T=f-O;R>0&&e.push({label:"Right Side Piece",length:R,width:O,qty:1}),T>0&&e.push({label:"Right Bottom Strip",length:g,width:T,qty:1})}else e.push({label:"Right Strip",length:g,width:f,qty:1});if(u>0)if(B>0){const w=i?l:o,E=i?o:l,q=Math.floor(p/w),H=Math.floor(u/E),D=q*w,O=H*E,R=p-D,T=u-O;T>0&&e.push({label:"Bottom Strip",length:p,width:T,qty:1}),R>0&&e.push({label:"Bottom End Piece",length:R,width:O,qty:1})}else e.push({label:"Bottom Strip",length:p,width:u,qty:1});const m=d*f*k/1e9*M,b=o*l*k/1e9*M,A=x*b,I=m-A,a=A/m*100,y=100-a;return{totalBlanks:x,primaryBlanks:s,rightBlanks:$,bottomBlanks:B,sheetWeight:m,blankWeight:b,outputWeight:A,scrapWeight:I,yieldPct:a,scrapPct:y,scrapPieces:e,layout:{along:n,across:r,blankL:o,blankW:l,rightW:g,rightH:P,bottomW:p,bottomH:u,rightBlanks:$,bottomBlanks:B,rightRotated:h,bottomRotated:i}}}W("calcBtn").addEventListener("click",()=>{const d=+W("sheetL").value,f=+W("sheetW").value,o=+W("thickness").value,l=+W("blankL").value,k=+W("blankW").value,M=C.getName();let n=C.getDensity();if(!d||!f||!o||!l||!k||!n){alert("Please fill in all fields.");return}const r=j(d,f,l,k,o,n),s=j(d,f,k,l,o,n),g=a=>a.reduce((y,w)=>Math.max(y,w.length*w.width),0),P=a=>a.length?a.reduce((y,w)=>w.length*w.width>y.length*y.width?w:y,a[0]):{length:0,width:0},p=r.scrapPieces.length,u=s.scrapPieces.length,v=g(r.scrapPieces),S=g(s.scrapPieces),$=P(r.scrapPieces),h=P(s.scrapPieces);r.yieldPct===s.yieldPct&&(p<u||u<p||Math.max($.length,$.width)>Math.max(h.length,h.width)||Math.max(h.length,h.width)>Math.max($.length,$.width));let t="TIE",c="Both layouts are equivalent.";r.yieldPct>s.yieldPct?(t="A",c="Option A provides better material utilization."):s.yieldPct>r.yieldPct?(t="B",c="Option B provides better material utilization."):r.scrapPct<s.scrapPct?(t="A",c="Option A produces less scrap."):s.scrapPct<r.scrapPct?(t="B",c="Option B produces less scrap."):r.totalBlanks>s.totalBlanks?(t="A",c="Option A produces more blanks."):s.totalBlanks>r.totalBlanks?(t="B",c="Option B produces more blanks."):p<u?(t="A",c="Option A generates fewer scrap pieces and better scrap recovery."):u<p?(t="B",c="Option B generates fewer scrap pieces and better scrap recovery."):v>S?(t="A",c="Option A produces larger reusable remnants."):S>v&&(t="B",c="Option B produces larger reusable remnants.");const B=t==="TIE"?"":(t==="A"||t==="B")&&(p!==u||v!==S)&&r.yieldPct===s.yieldPct&&r.totalBlanks===s.totalBlanks?" — Better Scrap Recovery":"",i=t==="B"?s:r,x=W("results");x.classList.remove("hidden"),x.classList.remove("result-fade-in"),x.offsetWidth,x.classList.add("result-fade-in"),setTimeout(()=>x.scrollIntoView({behavior:"smooth",block:"nearest"}),50);const e=(a,y=2)=>a.toFixed(y),m=(a,y)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${a}</h3>${y}</div>`,b=(a,y)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${a}</span><span class="font-medium text-sm">${y}</span></div>`,A=t==="TIE"?`<div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 flex items-start gap-3">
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
          ${m("Production Summary",`
            ${b("Recommended Layout",t==="TIE"?"Equal Efficiency":`Option ${t}`)}
            ${b("Total Blanks",`<span class="result-updated">${i.totalBlanks}</span>`)}
          `)}
          ${m("Yield Analysis",`
            ${b("Material Utilization",`${e(i.yieldPct)}%`)}
            ${b("Scrap",`${e(i.scrapPct)}%`)}
          `)}
          ${m("Weight Analysis",`
            ${b("Input Weight",`${e(i.sheetWeight)} kg`)}
            ${b("Output Weight",`${e(i.outputWeight)} kg`)}
            ${b("Scrap Weight",`${e(i.scrapWeight)} kg`)}
            ${b("Blank Weight",`${e(i.blankWeight,4)} kg`)}
          `)}
          ${m("Scrap Geometry",`
            ${b("Scrap Pieces — A",`${p}`)}
            ${b("Scrap Pieces — B",`${u}`)}
            ${b("Largest Scrap — A",`${v>0?e(v/1e6,4)+" m²":"—"}`)}
            ${b("Largest Scrap — B",`${S>0?e(S/1e6,4)+" m²":"—"}`)}
          `)}
          ${m("Scrap Pieces — Option A",`
            ${r.scrapPieces.map(a=>b(`${a.label} (×${a.qty})`,`${e(a.length,1)} × ${e(a.width,1)} mm`)).join("")}
            ${r.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${m("Scrap Pieces — Option B",`
            ${s.scrapPieces.map(a=>b(`${a.label} (×${a.qty})`,`${e(a.length,1)} × ${e(a.width,1)} mm`)).join("")}
            ${s.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
        </div>

        <div class="bg-surface-card border border-border rounded-xl p-5">
          <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Option Comparison</h3>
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
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option A ${t==="A"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(d,f,r.layout.blankL,r.layout.blankW,r.layout.along,r.layout.across,r.layout)}</div>
          </div>
          <div class="bg-surface-card border ${t==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option B ${t==="B"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(d,f,s.layout.blankL,s.layout.blankW,s.layout.along,s.layout.across,s.layout)}</div>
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
      `;const I={calculatorName:"Blanks Per Sheet Calculator",calculatorSlug:"blanks-per-sheet-calculator",inputs:[{label:"Sheet Size",value:`${d} × ${f} mm`},{label:"Thickness",value:`${o} mm`},{label:"Blank Size",value:`${l} × ${k} mm`},{label:"Material",value:M}],results:[{label:"Recommended",value:t==="TIE"?"Both Equal":`Option ${t}`},{label:"Total Blanks",value:String(i.totalBlanks)},{label:"Material Utilization",value:`${e(i.yieldPct)}%`},{label:"Scrap",value:`${e(i.scrapPct)}%`},{label:"Sheet Weight",value:`${e(i.sheetWeight)} kg`},{label:"Output Weight",value:`${e(i.outputWeight)} kg`},{label:"Scrap Weight",value:`${e(i.scrapWeight)} kg`}]};document.getElementById("copyBtn").addEventListener("click",()=>N(I)),document.getElementById("pdfBtn").addEventListener("click",()=>Y(I))});function L(d,f,o,l,k,M,n){const s=f/d*100,g=o/d*100,P=l/d*100;let p="";for(let h=0;h<k;h++)for(let t=0;t<M;t++)p+=`<rect x="${h*g}" y="${t*P}" width="${g}" height="${P}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const u=k*g;if(n.rightBlanks>0){const h=n.rightRotated?l:o,t=n.rightRotated?o:l,c=h/d*100,B=t/d*100,i=Math.floor(n.rightW/h),x=Math.floor(n.rightH/t);for(let e=0;e<i;e++)for(let m=0;m<x;m++)p+=`<rect x="${u+e*c}" y="${m*B}" width="${c}" height="${B}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const v=M*P;if(n.bottomBlanks>0){const h=n.bottomRotated?l:o,t=n.bottomRotated?o:l,c=h/d*100,B=t/d*100,i=Math.floor(n.bottomW/h),x=Math.floor(n.bottomH/t);for(let e=0;e<i;e++)for(let m=0;m<x;m++)p+=`<rect x="${e*c}" y="${v+m*B}" width="${c}" height="${B}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const S=100-u,$=s-v;return`<svg viewBox="0 0 100 ${s}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${s}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${p}
        ${S>.5?`<rect x="${u}" y="0" width="${S}" height="${s}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${$>.5?`<rect x="0" y="${v}" width="${k*g}" height="${$}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
