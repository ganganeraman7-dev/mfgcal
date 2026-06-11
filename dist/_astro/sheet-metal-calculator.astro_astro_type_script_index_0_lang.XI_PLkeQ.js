import{c as Y}from"./material-dropdown.aTjvk9ij.js";const N=document.getElementById("app");N.innerHTML=`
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
    `;const M=n=>document.getElementById(n),C=Y({container:document.getElementById("matDropdown"),onSelect:()=>{}});function I(n,u,a,c,$,w){const e=Math.floor(n/a),o=Math.floor(u/c),y=e*o,h=n-e*a,f=u,p=e*a,g=u-o*c,B=Math.floor(h/a)*Math.floor(f/c),v=Math.floor(h/c)*Math.floor(f/a),x=Math.max(B,v),r=v>B,i=Math.floor(p/a)*Math.floor(g/c),b=Math.floor(p/c)*Math.floor(g/a),s=Math.max(i,b),m=b>i,d=y+x+s,t=[];if(h>0)if(x>0){const P=r?c:a,S=r?a:c,O=Math.floor(h/P),D=Math.floor(f/S),q=O*P,W=D*S,A=h-q,R=u-W;A>0&&t.push({label:"Right Side Piece",length:A,width:W,qty:1}),R>0&&t.push({label:"Right Bottom Strip",length:h,width:R,qty:1})}else t.push({label:"Right Strip",length:h,width:u,qty:1});if(g>0)if(s>0){const P=m?c:a,S=m?a:c,O=Math.floor(p/P),D=Math.floor(g/S),q=O*P,W=D*S,A=p-q,R=g-W;R>0&&t.push({label:"Bottom Strip",length:p,width:R,qty:1}),A>0&&t.push({label:"Bottom End Piece",length:A,width:W,qty:1})}else t.push({label:"Bottom Strip",length:p,width:g,qty:1});const l=n*u*$/1e9*w,k=a*c*$/1e9*w,H=d*k,T=l-H,j=H/l*100,E=100-j;return{totalBlanks:d,primaryBlanks:y,rightBlanks:x,bottomBlanks:s,sheetWeight:l,blankWeight:k,outputWeight:H,scrapWeight:T,yieldPct:j,scrapPct:E,scrapPieces:t,layout:{along:e,across:o,blankL:a,blankW:c,rightW:h,rightH:f,bottomW:p,bottomH:g,rightBlanks:x,bottomBlanks:s,rightRotated:r,bottomRotated:m}}}M("calcBtn").addEventListener("click",()=>{const n=+M("sheetL").value,u=+M("sheetW").value,a=+M("thickness").value,c=+M("blankL").value,$=+M("blankW").value;C.getName();let w=C.getDensity();if(!n||!u||!a||!c||!$||!w){alert("Please fill in all fields.");return}const e=I(n,u,c,$,a,w),o=I(n,u,$,c,a,w),y=t=>t.reduce((l,k)=>Math.max(l,k.length*k.width),0),h=t=>t.length?t.reduce((l,k)=>k.length*k.width>l.length*l.width?k:l,t[0]):{length:0,width:0},f=e.scrapPieces.length,p=o.scrapPieces.length,g=y(e.scrapPieces),B=y(o.scrapPieces),v=h(e.scrapPieces),x=h(o.scrapPieces);e.yieldPct===o.yieldPct&&(f<p||p<f||Math.max(v.length,v.width)>Math.max(x.length,x.width)||Math.max(x.length,x.width)>Math.max(v.length,v.width));let r="A";(o.totalBlanks>e.totalBlanks||o.totalBlanks===e.totalBlanks&&o.yieldPct>e.yieldPct)&&(r="B");const i=r==="A"?e:o,b=M("results");b.classList.remove("hidden"),b.classList.remove("result-fade-in"),b.offsetWidth,b.classList.add("result-fade-in"),setTimeout(()=>b.scrollIntoView({behavior:"smooth",block:"nearest"}),50);const s=(t,l=2)=>t.toFixed(l),m=(t,l)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="heading-3-label mb-3">${t}</h3>${l}</div>`,d=(t,l)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${t}</span><span class="font-medium text-sm">${l}</span></div>`;b.innerHTML=`
        <div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
          <span class="text-2xl">✅</span>
          <div>
            <p class="font-semibold text-success">Recommended: Option ${r}</p>
            <p class="text-sm text-text-muted mt-1">Highest Yield • Lowest Scrap • Maximum Production Output</p>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          ${m("Production Summary",`
            ${d("Recommended Layout",`Option ${r}`)}
            ${d("Total Blanks",`<span class="result-updated">${i.totalBlanks}</span>`)}
          `)}
          ${m("Yield Analysis",`
            ${d("Material Utilization",`${s(i.yieldPct)}%`)}
            ${d("Scrap",`${s(i.scrapPct)}%`)}
          `)}
          ${m("Weight Analysis",`
            ${d("Input Weight",`${s(i.sheetWeight)} kg`)}
            ${d("Output Weight",`${s(i.outputWeight)} kg`)}
            ${d("Scrap Weight",`${s(i.scrapWeight)} kg`)}
            ${d("Blank Weight",`${s(i.blankWeight,4)} kg`)}
          `)}
          ${m("Scrap Geometry",`
            ${d("Scrap Pieces — A",`${f}`)}
            ${d("Scrap Pieces — B",`${p}`)}
            ${d("Largest Scrap — A",`${g>0?s(g/1e6,4)+" m²":"—"}`)}
            ${d("Largest Scrap — B",`${B>0?s(B/1e6,4)+" m²":"—"}`)}
          `)}
          ${m("Scrap Pieces — Option A",`
            ${e.scrapPieces.map(t=>d(`${t.label} (×${t.qty})`,`${s(t.length,1)} × ${s(t.width,1)} mm`)).join("")}
            ${e.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${m("Scrap Pieces — Option B",`
            ${o.scrapPieces.map(t=>d(`${t.label} (×${t.qty})`,`${s(t.length,1)} × ${s(t.width,1)} mm`)).join("")}
            ${o.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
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
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${r==="A"?"text-success font-semibold":""}">${e.totalBlanks}</td><td class="py-2 ${r==="B"?"text-success font-semibold":""}">${o.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${r==="A"?"text-success font-semibold":""}">${s(e.yieldPct)}%</td><td class="py-2 ${r==="B"?"text-success font-semibold":""}">${s(o.yieldPct)}%</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${s(e.scrapPct)}%</td><td class="py-2">${s(o.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${s(e.scrapWeight)} kg</td><td class="py-2">${s(o.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${r==="A"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option A ${r==="A"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,u,e.layout.blankL,e.layout.blankW,e.layout.along,e.layout.across,e.layout)}</div>
          </div>
          <div class="bg-surface-card border ${r==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="heading-3-label mb-3">Option B ${r==="B"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,u,o.layout.blankL,o.layout.blankW,o.layout.along,o.layout.across,o.layout)}</div>
          </div>
        </div>
      `});function L(n,u,a,c,$,w,e){const y=u/n*100,h=a/n*100,f=c/n*100;let p="";for(let r=0;r<$;r++)for(let i=0;i<w;i++)p+=`<rect x="${r*h}" y="${i*f}" width="${h}" height="${f}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const g=$*h;if(e.rightBlanks>0){const r=e.rightRotated?c:a,i=e.rightRotated?a:c,b=r/n*100,s=i/n*100,m=Math.floor(e.rightW/r),d=Math.floor(e.rightH/i);for(let t=0;t<m;t++)for(let l=0;l<d;l++)p+=`<rect x="${g+t*b}" y="${l*s}" width="${b}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const B=w*f;if(e.bottomBlanks>0){const r=e.bottomRotated?c:a,i=e.bottomRotated?a:c,b=r/n*100,s=i/n*100,m=Math.floor(e.bottomW/r),d=Math.floor(e.bottomH/i);for(let t=0;t<m;t++)for(let l=0;l<d;l++)p+=`<rect x="${t*b}" y="${B+l*s}" width="${b}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const v=100-g,x=y-B;return`<svg viewBox="0 0 100 ${y}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${y}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${p}
        ${v>.5?`<rect x="${g}" y="0" width="${v}" height="${y}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${x>.5?`<rect x="0" y="${B}" width="${$*h}" height="${x}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
