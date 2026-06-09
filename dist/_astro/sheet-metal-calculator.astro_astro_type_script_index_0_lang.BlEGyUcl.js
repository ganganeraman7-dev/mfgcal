import{c as Y}from"./material-dropdown.aTjvk9ij.js";const N=document.getElementById("app");N.innerHTML=`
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
    `;const M=n=>document.getElementById(n),C=Y({container:document.getElementById("matDropdown"),onSelect:()=>{}});function I(n,u,a,l,$,w){const e=Math.floor(n/a),o=Math.floor(u/l),y=e*o,p=n-e*a,f=u,h=e*a,b=u-o*l,k=Math.floor(p/a)*Math.floor(f/l),v=Math.floor(p/l)*Math.floor(f/a),x=Math.max(k,v),r=v>k,i=Math.floor(h/a)*Math.floor(b/l),m=Math.floor(h/l)*Math.floor(b/a),s=Math.max(i,m),g=m>i,d=y+x+s,t=[];if(p>0)if(x>0){const P=r?l:a,S=r?a:l,O=Math.floor(p/P),D=Math.floor(f/S),q=O*P,W=D*S,A=p-q,R=u-W;A>0&&t.push({label:"Right Side Piece",length:A,width:W,qty:1}),R>0&&t.push({label:"Right Bottom Strip",length:p,width:R,qty:1})}else t.push({label:"Right Strip",length:p,width:u,qty:1});if(b>0)if(s>0){const P=g?l:a,S=g?a:l,O=Math.floor(h/P),D=Math.floor(b/S),q=O*P,W=D*S,A=h-q,R=b-W;R>0&&t.push({label:"Bottom Strip",length:h,width:R,qty:1}),A>0&&t.push({label:"Bottom End Piece",length:A,width:W,qty:1})}else t.push({label:"Bottom Strip",length:h,width:b,qty:1});const c=n*u*$/1e9*w,B=a*l*$/1e9*w,H=d*B,T=c-H,j=H/c*100,E=100-j;return{totalBlanks:d,primaryBlanks:y,rightBlanks:x,bottomBlanks:s,sheetWeight:c,blankWeight:B,outputWeight:H,scrapWeight:T,yieldPct:j,scrapPct:E,scrapPieces:t,layout:{along:e,across:o,blankL:a,blankW:l,rightW:p,rightH:f,bottomW:h,bottomH:b,rightBlanks:x,bottomBlanks:s,rightRotated:r,bottomRotated:g}}}M("calcBtn").addEventListener("click",()=>{const n=+M("sheetL").value,u=+M("sheetW").value,a=+M("thickness").value,l=+M("blankL").value,$=+M("blankW").value;C.getName();let w=C.getDensity();if(!n||!u||!a||!l||!$||!w){alert("Please fill in all fields.");return}const e=I(n,u,l,$,a,w),o=I(n,u,$,l,a,w),y=t=>t.reduce((c,B)=>Math.max(c,B.length*B.width),0),p=t=>t.length?t.reduce((c,B)=>B.length*B.width>c.length*c.width?B:c,t[0]):{length:0,width:0},f=e.scrapPieces.length,h=o.scrapPieces.length,b=y(e.scrapPieces),k=y(o.scrapPieces),v=p(e.scrapPieces),x=p(o.scrapPieces);e.yieldPct===o.yieldPct&&(f<h||h<f||Math.max(v.length,v.width)>Math.max(x.length,x.width)||Math.max(x.length,x.width)>Math.max(v.length,v.width));let r="A";(o.totalBlanks>e.totalBlanks||o.totalBlanks===e.totalBlanks&&o.yieldPct>e.yieldPct)&&(r="B");const i=r==="A"?e:o,m=M("results");m.classList.remove("hidden"),m.classList.remove("result-fade-in"),m.offsetWidth,m.classList.add("result-fade-in"),setTimeout(()=>m.scrollIntoView({behavior:"smooth",block:"nearest"}),50);const s=(t,c=2)=>t.toFixed(c),g=(t,c)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${t}</h3>${c}</div>`,d=(t,c)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${t}</span><span class="font-medium text-sm">${c}</span></div>`;m.innerHTML=`
        <div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
          <span class="text-2xl">✅</span>
          <div>
            <p class="font-semibold text-success">Recommended: Option ${r}</p>
            <p class="text-sm text-text-muted mt-1">Highest Yield • Lowest Scrap • Maximum Production Output</p>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          ${g("Production Summary",`
            ${d("Recommended Layout",`Option ${r}`)}
            ${d("Total Blanks",`<span class="result-updated">${i.totalBlanks}</span>`)}
          `)}
          ${g("Yield Analysis",`
            ${d("Material Utilization",`${s(i.yieldPct)}%`)}
            ${d("Scrap",`${s(i.scrapPct)}%`)}
          `)}
          ${g("Weight Analysis",`
            ${d("Input Weight",`${s(i.sheetWeight)} kg`)}
            ${d("Output Weight",`${s(i.outputWeight)} kg`)}
            ${d("Scrap Weight",`${s(i.scrapWeight)} kg`)}
            ${d("Blank Weight",`${s(i.blankWeight,4)} kg`)}
          `)}
          ${g("Scrap Geometry",`
            ${d("Scrap Pieces — A",`${f}`)}
            ${d("Scrap Pieces — B",`${h}`)}
            ${d("Largest Scrap — A",`${b>0?s(b/1e6,4)+" m²":"—"}`)}
            ${d("Largest Scrap — B",`${k>0?s(k/1e6,4)+" m²":"—"}`)}
          `)}
          ${g("Scrap Pieces — Option A",`
            ${e.scrapPieces.map(t=>d(`${t.label} (×${t.qty})`,`${s(t.length,1)} × ${s(t.width,1)} mm`)).join("")}
            ${e.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${g("Scrap Pieces — Option B",`
            ${o.scrapPieces.map(t=>d(`${t.label} (×${t.qty})`,`${s(t.length,1)} × ${s(t.width,1)} mm`)).join("")}
            ${o.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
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
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option A ${r==="A"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,u,e.layout.blankL,e.layout.blankW,e.layout.along,e.layout.across,e.layout)}</div>
          </div>
          <div class="bg-surface-card border ${r==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option B ${r==="B"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${L(n,u,o.layout.blankL,o.layout.blankW,o.layout.along,o.layout.across,o.layout)}</div>
          </div>
        </div>
      `});function L(n,u,a,l,$,w,e){const y=u/n*100,p=a/n*100,f=l/n*100;let h="";for(let r=0;r<$;r++)for(let i=0;i<w;i++)h+=`<rect x="${r*p}" y="${i*f}" width="${p}" height="${f}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const b=$*p;if(e.rightBlanks>0){const r=e.rightRotated?l:a,i=e.rightRotated?a:l,m=r/n*100,s=i/n*100,g=Math.floor(e.rightW/r),d=Math.floor(e.rightH/i);for(let t=0;t<g;t++)for(let c=0;c<d;c++)h+=`<rect x="${b+t*m}" y="${c*s}" width="${m}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const k=w*f;if(e.bottomBlanks>0){const r=e.bottomRotated?l:a,i=e.bottomRotated?a:l,m=r/n*100,s=i/n*100,g=Math.floor(e.bottomW/r),d=Math.floor(e.bottomH/i);for(let t=0;t<g;t++)for(let c=0;c<d;c++)h+=`<rect x="${t*m}" y="${k+c*s}" width="${m}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const v=100-b,x=y-k;return`<svg viewBox="0 0 100 ${y}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${y}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${h}
        ${v>.5?`<rect x="${b}" y="0" width="${v}" height="${y}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${x>.5?`<rect x="0" y="${k}" width="${$*p}" height="${x}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
