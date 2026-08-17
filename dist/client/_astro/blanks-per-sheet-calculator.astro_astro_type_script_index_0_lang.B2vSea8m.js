globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.DnPWImCA.js";import{n as t,r as n}from"./result-actions._O7QkYLk.js";var r=document.getElementById(`app`);r.innerHTML=`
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
    `;var i=e=>document.getElementById(e),a=e({container:document.getElementById(`matDropdown`),onSelect:()=>{}});function o(e,t,n,r,i,a){let o=Math.floor(e/n),s=Math.floor(t/r),c=o*s,l=e-o*n,u=t,d=o*n,f=t-s*r,p=Math.floor(l/n)*Math.floor(u/r),m=Math.floor(l/r)*Math.floor(u/n),h=Math.max(p,m),g=m>p,_=Math.floor(d/n)*Math.floor(f/r),v=Math.floor(d/r)*Math.floor(f/n),y=Math.max(_,v),b=v>_,x=c+h+y,S=[];if(l>0)if(h>0){let e=g?r:n,i=g?n:r,a=Math.floor(l/e),o=Math.floor(u/i),s=a*e,c=o*i,d=l-s,f=t-c;d>0&&S.push({label:`Right Side Piece`,length:d,width:c,qty:1}),f>0&&S.push({label:`Right Bottom Strip`,length:l,width:f,qty:1})}else S.push({label:`Right Strip`,length:l,width:t,qty:1});if(f>0)if(y>0){let e=b?r:n,t=b?n:r,i=Math.floor(d/e),a=Math.floor(f/t),o=i*e,s=a*t,c=d-o,l=f-s;l>0&&S.push({label:`Bottom Strip`,length:d,width:l,qty:1}),c>0&&S.push({label:`Bottom End Piece`,length:c,width:s,qty:1})}else S.push({label:`Bottom Strip`,length:d,width:f,qty:1});let C=e*t*i/1e9*a,w=n*r*i/1e9*a,T=x*w,E=C-T,D=T/C*100;return{totalBlanks:x,primaryBlanks:c,rightBlanks:h,bottomBlanks:y,sheetWeight:C,blankWeight:w,outputWeight:T,scrapWeight:E,yieldPct:D,scrapPct:100-D,scrapPieces:S,layout:{along:o,across:s,blankL:n,blankW:r,rightW:l,rightH:u,bottomW:d,bottomH:f,rightBlanks:h,bottomBlanks:y,rightRotated:g,bottomRotated:b}}}i(`calcBtn`).addEventListener(`click`,()=>{let e=+i(`sheetL`).value,r=+i(`sheetW`).value,c=+i(`thickness`).value,l=+i(`blankL`).value,u=+i(`blankW`).value,d=a.getName(),f=a.getDensity();if(!e||!r||!c||!l||!u||!f){alert(`Please fill in all fields.`);return}let p=o(e,r,l,u,c,f),m=o(e,r,u,l,c,f),h=e=>e.reduce((e,t)=>Math.max(e,t.length*t.width),0),g=e=>e.length?e.reduce((e,t)=>t.length*t.width>e.length*e.width?t:e,e[0]):{length:0,width:0},_=p.scrapPieces.length,v=m.scrapPieces.length,y=h(p.scrapPieces),b=h(m.scrapPieces),x=g(p.scrapPieces),S=g(m.scrapPieces);p.yieldPct===m.yieldPct&&(_<v||v<_||Math.max(x.length,x.width)>Math.max(S.length,S.width)||(Math.max(S.length,S.width),Math.max(x.length,x.width)));let C=`TIE`,w=`Both layouts are equivalent.`;p.yieldPct>m.yieldPct?(C=`A`,w=`Option A provides better material utilization.`):m.yieldPct>p.yieldPct?(C=`B`,w=`Option B provides better material utilization.`):p.scrapPct<m.scrapPct?(C=`A`,w=`Option A produces less scrap.`):m.scrapPct<p.scrapPct?(C=`B`,w=`Option B produces less scrap.`):p.totalBlanks>m.totalBlanks?(C=`A`,w=`Option A produces more blanks.`):m.totalBlanks>p.totalBlanks?(C=`B`,w=`Option B produces more blanks.`):_<v?(C=`A`,w=`Option A generates fewer scrap pieces and better scrap recovery.`):v<_?(C=`B`,w=`Option B generates fewer scrap pieces and better scrap recovery.`):y>b?(C=`A`,w=`Option A produces larger reusable remnants.`):b>y&&(C=`B`,w=`Option B produces larger reusable remnants.`);let T=C===`TIE`?``:(C===`A`||C===`B`)&&(_!==v||y!==b)&&p.yieldPct===m.yieldPct&&p.totalBlanks===m.totalBlanks?` — Better Scrap Recovery`:``,E=C===`B`?m:p,D=i(`results`);D.classList.remove(`hidden`),D.classList.remove(`result-fade-in`),D.offsetWidth,D.classList.add(`result-fade-in`),setTimeout(()=>D.scrollIntoView({behavior:`smooth`,block:`nearest`}),50);let O=(e,t=2)=>e.toFixed(t),k=(e,t)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="heading-3-label mb-3">${e}</h3>${t}</div>`,A=(e,t)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${e}</span><span class="font-medium text-sm">${t}</span></div>`;D.innerHTML=`
        ${C===`TIE`?`<div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">⭐</span>
            <div>
              <p class="font-semibold text-blue-400">Both Layouts Are Equally Efficient</p>
              <p class="text-sm text-text-muted mt-1">${w}</p>
            </div>
          </div>`:`<div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">✅</span>
            <div>
              <p class="font-semibold text-success">Recommended: Option ${C}${T}</p>
              <p class="text-sm text-text-muted mt-1">${w}</p>
            </div>
          </div>`}

        <div class="grid sm:grid-cols-2 gap-4">
          ${k(`Production Summary`,`
            ${A(`Recommended Layout`,C===`TIE`?`Equal Efficiency`:`Option ${C}`)}
            ${A(`Total Blanks`,`<span class="result-updated">${E.totalBlanks}</span>`)}
          `)}
          ${k(`Yield Analysis`,`
            ${A(`Material Utilization`,`${O(E.yieldPct)}%`)}
            ${A(`Scrap`,`${O(E.scrapPct)}%`)}
          `)}
          ${k(`Weight Analysis`,`
            ${A(`Input Weight`,`${O(E.sheetWeight)} kg`)}
            ${A(`Output Weight`,`${O(E.outputWeight)} kg`)}
            ${A(`Scrap Weight`,`${O(E.scrapWeight)} kg`)}
            ${A(`Blank Weight`,`${O(E.blankWeight,4)} kg`)}
          `)}
          ${k(`Scrap Geometry`,`
            ${A(`Scrap Pieces — A`,`${_}`)}
            ${A(`Scrap Pieces — B`,`${v}`)}
            ${A(`Largest Scrap — A`,`${y>0?O(y/1e6,4)+` m²`:`—`}`)}
            ${A(`Largest Scrap — B`,`${b>0?O(b/1e6,4)+` m²`:`—`}`)}
          `)}
          ${k(`Scrap Pieces — Option A`,`
            ${p.scrapPieces.map(e=>A(`${e.label} (×${e.qty})`,`${O(e.length,1)} × ${O(e.width,1)} mm`)).join(``)}
            ${p.scrapPieces.length===0?`<p class="text-sm text-text-muted">No measurable scrap</p>`:``}
          `)}
          ${k(`Scrap Pieces — Option B`,`
            ${m.scrapPieces.map(e=>A(`${e.label} (×${e.qty})`,`${O(e.length,1)} × ${O(e.width,1)} mm`)).join(``)}
            ${m.scrapPieces.length===0?`<p class="text-sm text-text-muted">No measurable scrap</p>`:``}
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
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${C===`A`?`text-success font-semibold`:``}">${p.totalBlanks}</td><td class="py-2 ${C===`B`?`text-success font-semibold`:``}">${m.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${C===`A`?`text-success font-semibold`:``}">${O(p.yieldPct)}%</td><td class="py-2 ${C===`B`?`text-success font-semibold`:``}">${O(m.yieldPct)}%</td></tr>                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${O(p.scrapPct)}%</td><td class="py-2">${O(m.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${O(p.scrapWeight)} kg</td><td class="py-2">${O(m.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${C===`A`?`border-success`:`border-border`} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option A ${C===`A`?`<span class="text-success ml-2">★ Recommended</span>`:C===`TIE`?`<span class="text-blue-400 ml-2">Equal Efficiency</span>`:``}</h3>
            <div class="aspect-[4/3] relative">${s(e,r,p.layout.blankL,p.layout.blankW,p.layout.along,p.layout.across,p.layout)}</div>
          </div>
          <div class="bg-surface-card border ${C===`B`?`border-success`:`border-border`} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option B ${C===`B`?`<span class="text-success ml-2">★ Recommended</span>`:C===`TIE`?`<span class="text-blue-400 ml-2">Equal Efficiency</span>`:``}</h3>
            <div class="aspect-[4/3] relative">${s(e,r,m.layout.blankL,m.layout.blankW,m.layout.along,m.layout.across,m.layout)}</div>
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
      `;let j={calculatorName:`Blanks Per Sheet Calculator`,calculatorSlug:`blanks-per-sheet-calculator`,inputs:[{label:`Sheet Size`,value:`${e} × ${r} mm`},{label:`Thickness`,value:`${c} mm`},{label:`Blank Size`,value:`${l} × ${u} mm`},{label:`Material`,value:d}],results:[{label:`Recommended`,value:C===`TIE`?`Both Equal`:`Option ${C}`},{label:`Total Blanks`,value:String(E.totalBlanks)},{label:`Material Utilization`,value:`${O(E.yieldPct)}%`},{label:`Scrap`,value:`${O(E.scrapPct)}%`},{label:`Sheet Weight`,value:`${O(E.sheetWeight)} kg`},{label:`Output Weight`,value:`${O(E.outputWeight)} kg`},{label:`Scrap Weight`,value:`${O(E.scrapWeight)} kg`}]};document.getElementById(`copyBtn`).addEventListener(`click`,()=>t(j)),document.getElementById(`pdfBtn`).addEventListener(`click`,()=>n(j))});function s(e,t,n,r,i,a,o){let s=t/e*100,c=n/e*100,l=r/e*100,u=``;for(let e=0;e<i;e++)for(let t=0;t<a;t++)u+=`<rect x="${e*c}" y="${t*l}" width="${c}" height="${l}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;let d=i*c;if(o.rightBlanks>0){let t=o.rightRotated?r:n,i=o.rightRotated?n:r,a=t/e*100,s=i/e*100,c=Math.floor(o.rightW/t),l=Math.floor(o.rightH/i);for(let e=0;e<c;e++)for(let t=0;t<l;t++)u+=`<rect x="${d+e*a}" y="${t*s}" width="${a}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}let f=a*l;if(o.bottomBlanks>0){let t=o.bottomRotated?r:n,i=o.bottomRotated?n:r,a=t/e*100,s=i/e*100,c=Math.floor(o.bottomW/t),l=Math.floor(o.bottomH/i);for(let e=0;e<c;e++)for(let t=0;t<l;t++)u+=`<rect x="${e*a}" y="${f+t*s}" width="${a}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}let p=100-d,m=s-f;return`<svg viewBox="0 0 100 ${s}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${s}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${u}
        ${p>.5?`<rect x="${d}" y="0" width="${p}" height="${s}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:``}
        ${m>.5?`<rect x="0" y="${f}" width="${i*c}" height="${m}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:``}
      </svg>`}