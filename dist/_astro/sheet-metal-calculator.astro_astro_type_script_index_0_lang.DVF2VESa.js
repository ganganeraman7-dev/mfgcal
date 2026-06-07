import{c as N}from"./material-dropdown.Dm-6Fo-H.js";const z=document.getElementById("app");z.innerHTML=`
      <div class="grid lg:grid-cols-[380px_1fr] gap-8">
        <!-- Inputs Panel -->
        <div class="space-y-6">
          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Sheet Details</h2>
            <div class="space-y-3">
              <label class="block"><span class="text-sm text-text-muted">Sheet Length (mm)</span>
                <input id="sheetL" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 2500" />
              </label>
              <label class="block"><span class="text-sm text-text-muted">Sheet Width (mm)</span>
                <input id="sheetW" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1250" />
              </label>
              <label class="block"><span class="text-sm text-text-muted">Thickness (mm)</span>
                <input id="thickness" type="number" step="0.1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 1.6" />
              </label>
            </div>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Blank Details</h2>
            <div class="space-y-3">
              <label class="block"><span class="text-sm text-text-muted">Blank Length (mm)</span>
                <input id="blankL" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 300" />
              </label>
              <label class="block"><span class="text-sm text-text-muted">Blank Width (mm)</span>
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
    `;const M=n=>document.getElementById(n),C=N({container:document.getElementById("matDropdown"),onSelect:()=>{}});function E(n,m,c,l,$,w){const e=Math.floor(n/c),o=Math.floor(m/l),y=e*o,p=n-e*c,g=m,h=e*c,u=m-o*l,B=Math.floor(p/c)*Math.floor(g/l),v=Math.floor(p/l)*Math.floor(g/c),f=Math.max(B,v),r=v>B,i=Math.floor(h/c)*Math.floor(u/l),x=Math.floor(h/l)*Math.floor(u/c),s=Math.max(i,x),b=x>i,d=y+f+s,t=[];if(p>0)if(f>0){const P=r?l:c,S=r?c:l,O=Math.floor(p/P),D=Math.floor(g/S),q=O*P,W=D*S,A=p-q,R=m-W;A>0&&t.push({label:"Right Side Piece",length:A,width:W,qty:1}),R>0&&t.push({label:"Right Bottom Strip",length:p,width:R,qty:1})}else t.push({label:"Right Strip",length:p,width:m,qty:1});if(u>0)if(s>0){const P=b?l:c,S=b?c:l,O=Math.floor(h/P),D=Math.floor(u/S),q=O*P,W=D*S,A=h-q,R=u-W;R>0&&t.push({label:"Bottom Strip",length:h,width:R,qty:1}),A>0&&t.push({label:"Bottom End Piece",length:A,width:W,qty:1})}else t.push({label:"Bottom Strip",length:h,width:u,qty:1});const a=n*m*$/1e9*w,k=c*l*$/1e9*w,H=d*k,T=a-H,j=H/a*100,Y=100-j;return{totalBlanks:d,primaryBlanks:y,rightBlanks:f,bottomBlanks:s,sheetWeight:a,blankWeight:k,outputWeight:H,scrapWeight:T,yieldPct:j,scrapPct:Y,scrapPieces:t,layout:{along:e,across:o,blankL:c,blankW:l,rightW:p,rightH:g,bottomW:h,bottomH:u,rightBlanks:f,bottomBlanks:s,rightRotated:r,bottomRotated:b}}}M("calcBtn").addEventListener("click",()=>{const n=+M("sheetL").value,m=+M("sheetW").value,c=+M("thickness").value,l=+M("blankL").value,$=+M("blankW").value;C.getName();let w=C.getDensity();if(!n||!m||!c||!l||!$||!w){alert("Please fill in all fields.");return}const e=E(n,m,l,$,c,w),o=E(n,m,$,l,c,w),y=t=>t.reduce((a,k)=>Math.max(a,k.length*k.width),0),p=t=>t.length?t.reduce((a,k)=>k.length*k.width>a.length*a.width?k:a,t[0]):{length:0,width:0},g=e.scrapPieces.length,h=o.scrapPieces.length,u=y(e.scrapPieces),B=y(o.scrapPieces),v=p(e.scrapPieces),f=p(o.scrapPieces);e.yieldPct===o.yieldPct&&(g<h||h<g||Math.max(v.length,v.width)>Math.max(f.length,f.width)||Math.max(f.length,f.width)>Math.max(v.length,v.width));let r="A";(o.totalBlanks>e.totalBlanks||o.totalBlanks===e.totalBlanks&&o.yieldPct>e.yieldPct)&&(r="B");const i=r==="A"?e:o,x=M("results");x.classList.remove("hidden");const s=(t,a=2)=>t.toFixed(a),b=(t,a)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${t}</h3>${a}</div>`,d=(t,a)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${t}</span><span class="font-medium text-sm">${a}</span></div>`;x.innerHTML=`
        <div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
          <span class="text-2xl">✅</span>
          <div>
            <p class="font-semibold text-success">Recommended: Option ${r}</p>
            <p class="text-sm text-text-muted mt-1">Highest Yield • Lowest Scrap • Maximum Production Output</p>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          ${b("Production Summary",`
            ${d("Recommended Layout",`Option ${r}`)}
            ${d("Total Blanks",`${i.totalBlanks}`)}
          `)}
          ${b("Yield Analysis",`
            ${d("Material Utilization",`${s(i.yieldPct)}%`)}
            ${d("Scrap",`${s(i.scrapPct)}%`)}
          `)}
          ${b("Weight Analysis",`
            ${d("Input Weight",`${s(i.sheetWeight)} kg`)}
            ${d("Output Weight",`${s(i.outputWeight)} kg`)}
            ${d("Scrap Weight",`${s(i.scrapWeight)} kg`)}
            ${d("Blank Weight",`${s(i.blankWeight,4)} kg`)}
          `)}
          ${b("Scrap Geometry",`
            ${d("Scrap Pieces — A",`${g}`)}
            ${d("Scrap Pieces — B",`${h}`)}
            ${d("Largest Scrap — A",`${u>0?s(u/1e6,4)+" m²":"—"}`)}
            ${d("Largest Scrap — B",`${B>0?s(B/1e6,4)+" m²":"—"}`)}
          `)}
          ${b("Scrap Pieces — Option A",`
            ${e.scrapPieces.map(t=>d(`${t.label} (×${t.qty})`,`${s(t.length,1)} × ${s(t.width,1)} mm`)).join("")}
            ${e.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${b("Scrap Pieces — Option B",`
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
            <div class="aspect-[4/3] relative">${I(n,m,e.layout.blankL,e.layout.blankW,e.layout.along,e.layout.across,e.layout)}</div>
          </div>
          <div class="bg-surface-card border ${r==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option B ${r==="B"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${I(n,m,o.layout.blankL,o.layout.blankW,o.layout.along,o.layout.across,o.layout)}</div>
          </div>
        </div>
      `});function I(n,m,c,l,$,w,e){const y=m/n*100,p=c/n*100,g=l/n*100;let h="";for(let r=0;r<$;r++)for(let i=0;i<w;i++)h+=`<rect x="${r*p}" y="${i*g}" width="${p}" height="${g}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const u=$*p;if(e.rightBlanks>0){const r=e.rightRotated?l:c,i=e.rightRotated?c:l,x=r/n*100,s=i/n*100,b=Math.floor(e.rightW/r),d=Math.floor(e.rightH/i);for(let t=0;t<b;t++)for(let a=0;a<d;a++)h+=`<rect x="${u+t*x}" y="${a*s}" width="${x}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const B=w*g;if(e.bottomBlanks>0){const r=e.bottomRotated?l:c,i=e.bottomRotated?c:l,x=r/n*100,s=i/n*100,b=Math.floor(e.bottomW/r),d=Math.floor(e.bottomH/i);for(let t=0;t<b;t++)for(let a=0;a<d;a++)h+=`<rect x="${t*x}" y="${B+a*s}" width="${x}" height="${s}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const v=100-u,f=y-B;return`<svg viewBox="0 0 100 ${y}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${y}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${h}
        ${v>.5?`<rect x="${u}" y="0" width="${v}" height="${y}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${f>.5?`<rect x="0" y="${B}" width="${$*p}" height="${f}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
