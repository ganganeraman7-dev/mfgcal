globalThis.process??={},globalThis.process.env??={};import{t as e}from"./material-dropdown.ClReKEcK.js";var t=document.getElementById(`app`);t.innerHTML=`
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
    `;var n=e=>document.getElementById(e),r=e({container:document.getElementById(`matDropdown`),onSelect:()=>{}});function i(e,t,n,r,i,a){let o=Math.floor(e/n),s=Math.floor(t/r),c=o*s,l=e-o*n,u=t,d=o*n,f=t-s*r,p=Math.floor(l/n)*Math.floor(u/r),m=Math.floor(l/r)*Math.floor(u/n),h=Math.max(p,m),g=m>p,_=Math.floor(d/n)*Math.floor(f/r),v=Math.floor(d/r)*Math.floor(f/n),y=Math.max(_,v),b=v>_,x=c+h+y,S=[];if(l>0)if(h>0){let e=g?r:n,i=g?n:r,a=Math.floor(l/e),o=Math.floor(u/i),s=a*e,c=o*i,d=l-s,f=t-c;d>0&&S.push({label:`Right Side Piece`,length:d,width:c,qty:1}),f>0&&S.push({label:`Right Bottom Strip`,length:l,width:f,qty:1})}else S.push({label:`Right Strip`,length:l,width:t,qty:1});if(f>0)if(y>0){let e=b?r:n,t=b?n:r,i=Math.floor(d/e),a=Math.floor(f/t),o=i*e,s=a*t,c=d-o,l=f-s;l>0&&S.push({label:`Bottom Strip`,length:d,width:l,qty:1}),c>0&&S.push({label:`Bottom End Piece`,length:c,width:s,qty:1})}else S.push({label:`Bottom Strip`,length:d,width:f,qty:1});let C=e*t*i/1e9*a,w=n*r*i/1e9*a,T=x*w,E=C-T,D=T/C*100;return{totalBlanks:x,primaryBlanks:c,rightBlanks:h,bottomBlanks:y,sheetWeight:C,blankWeight:w,outputWeight:T,scrapWeight:E,yieldPct:D,scrapPct:100-D,scrapPieces:S,layout:{along:o,across:s,blankL:n,blankW:r,rightW:l,rightH:u,bottomW:d,bottomH:f,rightBlanks:h,bottomBlanks:y,rightRotated:g,bottomRotated:b}}}n(`calcBtn`).addEventListener(`click`,()=>{let e=+n(`sheetL`).value,t=+n(`sheetW`).value,o=+n(`thickness`).value,s=+n(`blankL`).value,c=+n(`blankW`).value;r.getName();let l=r.getDensity();if(!e||!t||!o||!s||!c||!l){alert(`Please fill in all fields.`);return}let u=i(e,t,s,c,o,l),d=i(e,t,c,s,o,l),f=e=>e.reduce((e,t)=>Math.max(e,t.length*t.width),0),p=e=>e.length?e.reduce((e,t)=>t.length*t.width>e.length*e.width?t:e,e[0]):{length:0,width:0},m=u.scrapPieces.length,h=d.scrapPieces.length,g=f(u.scrapPieces),_=f(d.scrapPieces),v=p(u.scrapPieces),y=p(d.scrapPieces);u.yieldPct===d.yieldPct&&(m<h||h<m||Math.max(v.length,v.width)>Math.max(y.length,y.width)||(Math.max(y.length,y.width),Math.max(v.length,v.width)));let b=`A`;(d.totalBlanks>u.totalBlanks||d.totalBlanks===u.totalBlanks&&d.yieldPct>u.yieldPct)&&(b=`B`);let x=b===`A`?u:d,S=n(`results`);S.classList.remove(`hidden`),S.classList.remove(`result-fade-in`),S.offsetWidth,S.classList.add(`result-fade-in`),setTimeout(()=>S.scrollIntoView({behavior:`smooth`,block:`nearest`}),50);let C=(e,t=2)=>e.toFixed(t),w=(e,t)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="heading-3-label mb-3">${e}</h3>${t}</div>`,T=(e,t)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${e}</span><span class="font-medium text-sm">${t}</span></div>`;S.innerHTML=`
        <div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
          <span class="text-2xl">✅</span>
          <div>
            <p class="font-semibold text-success">Recommended: Option ${b}</p>
            <p class="text-sm text-text-muted mt-1">Highest Yield • Lowest Scrap • Maximum Production Output</p>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          ${w(`Production Summary`,`
            ${T(`Recommended Layout`,`Option ${b}`)}
            ${T(`Total Blanks`,`<span class="result-updated">${x.totalBlanks}</span>`)}
          `)}
          ${w(`Yield Analysis`,`
            ${T(`Material Utilization`,`${C(x.yieldPct)}%`)}
            ${T(`Scrap`,`${C(x.scrapPct)}%`)}
          `)}
          ${w(`Weight Analysis`,`
            ${T(`Input Weight`,`${C(x.sheetWeight)} kg`)}
            ${T(`Output Weight`,`${C(x.outputWeight)} kg`)}
            ${T(`Scrap Weight`,`${C(x.scrapWeight)} kg`)}
            ${T(`Blank Weight`,`${C(x.blankWeight,4)} kg`)}
          `)}
          ${w(`Scrap Geometry`,`
            ${T(`Scrap Pieces — A`,`${m}`)}
            ${T(`Scrap Pieces — B`,`${h}`)}
            ${T(`Largest Scrap — A`,`${g>0?C(g/1e6,4)+` m²`:`—`}`)}
            ${T(`Largest Scrap — B`,`${_>0?C(_/1e6,4)+` m²`:`—`}`)}
          `)}
          ${w(`Scrap Pieces — Option A`,`
            ${u.scrapPieces.map(e=>T(`${e.label} (×${e.qty})`,`${C(e.length,1)} × ${C(e.width,1)} mm`)).join(``)}
            ${u.scrapPieces.length===0?`<p class="text-sm text-text-muted">No measurable scrap</p>`:``}
          `)}
          ${w(`Scrap Pieces — Option B`,`
            ${d.scrapPieces.map(e=>T(`${e.label} (×${e.qty})`,`${C(e.length,1)} × ${C(e.width,1)} mm`)).join(``)}
            ${d.scrapPieces.length===0?`<p class="text-sm text-text-muted">No measurable scrap</p>`:``}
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
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${b===`A`?`text-success font-semibold`:``}">${u.totalBlanks}</td><td class="py-2 ${b===`B`?`text-success font-semibold`:``}">${d.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${b===`A`?`text-success font-semibold`:``}">${C(u.yieldPct)}%</td><td class="py-2 ${b===`B`?`text-success font-semibold`:``}">${C(d.yieldPct)}%</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${C(u.scrapPct)}%</td><td class="py-2">${C(d.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${C(u.scrapWeight)} kg</td><td class="py-2">${C(d.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${b===`A`?`border-success`:`border-border`} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option A ${b===`A`?`<span class="text-success ml-2">★ Recommended</span>`:``}</h3>
            <div class="aspect-[4/3] relative">${a(e,t,u.layout.blankL,u.layout.blankW,u.layout.along,u.layout.across,u.layout)}</div>
          </div>
          <div class="bg-surface-card border ${b===`B`?`border-success`:`border-border`} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option B ${b===`B`?`<span class="text-success ml-2">★ Recommended</span>`:``}</h3>
            <div class="aspect-[4/3] relative">${a(e,t,d.layout.blankL,d.layout.blankW,d.layout.along,d.layout.across,d.layout)}</div>
          </div>
        </div>
      `});function a(e,t,n,r,i,a,o){let s=t/e*100,c=n/e*100,l=r/e*100,u=``;for(let e=0;e<i;e++)for(let t=0;t<a;t++)u+=`<rect x="${e*c}" y="${t*l}" width="${c}" height="${l}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;let d=i*c;if(o.rightBlanks>0){let t=o.rightRotated?r:n,i=o.rightRotated?n:r,a=t/e*100,s=i/e*100,c=Math.floor(o.rightW/t),l=Math.floor(o.rightH/i);for(let e=0;e<c;e++)for(let t=0;t<l;t++)u+=`<rect x="${d+e*a}" y="${t*s}" width="${a}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}let f=a*l;if(o.bottomBlanks>0){let t=o.bottomRotated?r:n,i=o.bottomRotated?n:r,a=t/e*100,s=i/e*100,c=Math.floor(o.bottomW/t),l=Math.floor(o.bottomH/i);for(let e=0;e<c;e++)for(let t=0;t<l;t++)u+=`<rect x="${e*a}" y="${f+t*s}" width="${a}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}let p=100-d,m=s-f;return`<svg viewBox="0 0 100 ${s}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${s}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${u}
        ${p>.5?`<rect x="${d}" y="0" width="${p}" height="${s}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:``}
        ${m>.5?`<rect x="0" y="${f}" width="${i*c}" height="${m}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:``}
      </svg>`}