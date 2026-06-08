import{c as L}from"./material-dropdown.aTjvk9ij.js";const N=document.getElementById("app");N.innerHTML=`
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
    `;const S=n=>document.getElementById(n),D=L({container:document.getElementById("matDropdown"),onSelect:()=>{}});function j(n,g,l,i,v,P){const e=Math.floor(n/l),s=Math.floor(g/i),w=e*s,b=n-e*l,m=g,p=e*l,h=g-s*i,y=Math.floor(b/l)*Math.floor(m/i),B=Math.floor(b/i)*Math.floor(m/l),$=Math.max(y,B),t=B>y,o=Math.floor(p/l)*Math.floor(h/i),k=Math.floor(p/i)*Math.floor(h/l),u=Math.max(o,k),f=k>o,a=w+$+u,d=[];if(b>0)if($>0){const A=t?i:l,W=t?l:i,I=Math.floor(b/A),T=Math.floor(m/W),H=I*A,O=T*W,R=b-H,E=g-O;R>0&&d.push({label:"Right Side Piece",length:R,width:O,qty:1}),E>0&&d.push({label:"Right Bottom Strip",length:b,width:E,qty:1})}else d.push({label:"Right Strip",length:b,width:g,qty:1});if(h>0)if(u>0){const A=f?i:l,W=f?l:i,I=Math.floor(p/A),T=Math.floor(h/W),H=I*A,O=T*W,R=p-H,E=h-O;E>0&&d.push({label:"Bottom Strip",length:p,width:E,qty:1}),R>0&&d.push({label:"Bottom End Piece",length:R,width:O,qty:1})}else d.push({label:"Bottom Strip",length:p,width:h,qty:1});const r=n*g*v/1e9*P,q=l*i*v/1e9*P,c=a*q,x=r-c,M=c/r*100,z=100-M;return{totalBlanks:a,primaryBlanks:w,rightBlanks:$,bottomBlanks:u,sheetWeight:r,blankWeight:q,outputWeight:c,scrapWeight:x,yieldPct:M,scrapPct:z,scrapPieces:d,layout:{along:e,across:s,blankL:l,blankW:i,rightW:b,rightH:m,bottomW:p,bottomH:h,rightBlanks:$,bottomBlanks:u,rightRotated:t,bottomRotated:f}}}S("calcBtn").addEventListener("click",()=>{const n=+S("sheetL").value,g=+S("sheetW").value,l=+S("thickness").value,i=+S("blankL").value,v=+S("blankW").value;D.getName();let P=D.getDensity();if(!n||!g||!l||!i||!v||!P){alert("Please fill in all fields.");return}const e=j(n,g,i,v,l,P),s=j(n,g,v,i,l,P),w=c=>c.reduce((x,M)=>Math.max(x,M.length*M.width),0),b=c=>c.length?c.reduce((x,M)=>M.length*M.width>x.length*x.width?M:x,c[0]):{length:0,width:0},m=e.scrapPieces.length,p=s.scrapPieces.length,h=w(e.scrapPieces),y=w(s.scrapPieces),B=b(e.scrapPieces),$=b(s.scrapPieces);e.yieldPct===s.yieldPct&&(m<p||p<m||Math.max(B.length,B.width)>Math.max($.length,$.width)||Math.max($.length,$.width)>Math.max(B.length,B.width));let t="TIE",o="Both layouts are equivalent.";e.yieldPct>s.yieldPct?(t="A",o="Option A provides better material utilization."):s.yieldPct>e.yieldPct?(t="B",o="Option B provides better material utilization."):e.scrapPct<s.scrapPct?(t="A",o="Option A produces less scrap."):s.scrapPct<e.scrapPct?(t="B",o="Option B produces less scrap."):e.totalBlanks>s.totalBlanks?(t="A",o="Option A produces more blanks."):s.totalBlanks>e.totalBlanks?(t="B",o="Option B produces more blanks."):m<p?(t="A",o="Option A generates fewer scrap pieces and better scrap recovery."):p<m?(t="B",o="Option B generates fewer scrap pieces and better scrap recovery."):h>y?(t="A",o="Option A produces larger reusable remnants."):y>h&&(t="B",o="Option B produces larger reusable remnants.");const k=t==="TIE"?"":(t==="A"||t==="B")&&(m!==p||h!==y)&&e.yieldPct===s.yieldPct&&e.totalBlanks===s.totalBlanks?" — Better Scrap Recovery":"",u=t==="B"?s:e,f=S("results");f.classList.remove("hidden"),f.classList.remove("result-fade-in"),f.offsetWidth,f.classList.add("result-fade-in"),setTimeout(()=>f.scrollIntoView({behavior:"smooth",block:"nearest"}),50);const a=(c,x=2)=>c.toFixed(x),d=(c,x)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${c}</h3>${x}</div>`,r=(c,x)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${c}</span><span class="font-medium text-sm">${x}</span></div>`,q=t==="TIE"?`<div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">⭐</span>
            <div>
              <p class="font-semibold text-blue-400">Both Layouts Are Equally Efficient</p>
              <p class="text-sm text-text-muted mt-1">${o}</p>
            </div>
          </div>`:`<div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">✅</span>
            <div>
              <p class="font-semibold text-success">Recommended: Option ${t}${k}</p>
              <p class="text-sm text-text-muted mt-1">${o}</p>
            </div>
          </div>`;f.innerHTML=`
        ${q}

        <div class="grid sm:grid-cols-2 gap-4">
          ${d("Production Summary",`
            ${r("Recommended Layout",t==="TIE"?"Equal Efficiency":`Option ${t}`)}
            ${r("Total Blanks",`<span class="result-updated">${u.totalBlanks}</span>`)}
          `)}
          ${d("Yield Analysis",`
            ${r("Material Utilization",`${a(u.yieldPct)}%`)}
            ${r("Scrap",`${a(u.scrapPct)}%`)}
          `)}
          ${d("Weight Analysis",`
            ${r("Input Weight",`${a(u.sheetWeight)} kg`)}
            ${r("Output Weight",`${a(u.outputWeight)} kg`)}
            ${r("Scrap Weight",`${a(u.scrapWeight)} kg`)}
            ${r("Blank Weight",`${a(u.blankWeight,4)} kg`)}
          `)}
          ${d("Scrap Geometry",`
            ${r("Scrap Pieces — A",`${m}`)}
            ${r("Scrap Pieces — B",`${p}`)}
            ${r("Largest Scrap — A",`${h>0?a(h/1e6,4)+" m²":"—"}`)}
            ${r("Largest Scrap — B",`${y>0?a(y/1e6,4)+" m²":"—"}`)}
          `)}
          ${d("Scrap Pieces — Option A",`
            ${e.scrapPieces.map(c=>r(`${c.label} (×${c.qty})`,`${a(c.length,1)} × ${a(c.width,1)} mm`)).join("")}
            ${e.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${d("Scrap Pieces — Option B",`
            ${s.scrapPieces.map(c=>r(`${c.label} (×${c.qty})`,`${a(c.length,1)} × ${a(c.width,1)} mm`)).join("")}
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
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${t==="A"?"text-success font-semibold":""}">${e.totalBlanks}</td><td class="py-2 ${t==="B"?"text-success font-semibold":""}">${s.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${t==="A"?"text-success font-semibold":""}">${a(e.yieldPct)}%</td><td class="py-2 ${t==="B"?"text-success font-semibold":""}">${a(s.yieldPct)}%</td></tr>                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${a(e.scrapPct)}%</td><td class="py-2">${a(s.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${a(e.scrapWeight)} kg</td><td class="py-2">${a(s.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${t==="A"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option A ${t==="A"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${C(n,g,e.layout.blankL,e.layout.blankW,e.layout.along,e.layout.across,e.layout)}</div>
          </div>
          <div class="bg-surface-card border ${t==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option B ${t==="B"?'<span class="text-success ml-2">★ Recommended</span>':t==="TIE"?'<span class="text-blue-400 ml-2">Equal Efficiency</span>':""}</h3>
            <div class="aspect-[4/3] relative">${C(n,g,s.layout.blankL,s.layout.blankW,s.layout.along,s.layout.across,s.layout)}</div>
          </div>
        </div>
      `});function C(n,g,l,i,v,P,e){const w=g/n*100,b=l/n*100,m=i/n*100;let p="";for(let t=0;t<v;t++)for(let o=0;o<P;o++)p+=`<rect x="${t*b}" y="${o*m}" width="${b}" height="${m}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const h=v*b;if(e.rightBlanks>0){const t=e.rightRotated?i:l,o=e.rightRotated?l:i,k=t/n*100,u=o/n*100,f=Math.floor(e.rightW/t),a=Math.floor(e.rightH/o);for(let d=0;d<f;d++)for(let r=0;r<a;r++)p+=`<rect x="${h+d*k}" y="${r*u}" width="${k}" height="${u}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const y=P*m;if(e.bottomBlanks>0){const t=e.bottomRotated?i:l,o=e.bottomRotated?l:i,k=t/n*100,u=o/n*100,f=Math.floor(e.bottomW/t),a=Math.floor(e.bottomH/o);for(let d=0;d<f;d++)for(let r=0;r<a;r++)p+=`<rect x="${d*k}" y="${y+r*u}" width="${k}" height="${u}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const B=100-h,$=w-y;return`<svg viewBox="0 0 100 ${w}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${w}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${p}
        ${B>.5?`<rect x="${h}" y="0" width="${B}" height="${w}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${$>.5?`<rect x="0" y="${y}" width="${v*b}" height="${$}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
