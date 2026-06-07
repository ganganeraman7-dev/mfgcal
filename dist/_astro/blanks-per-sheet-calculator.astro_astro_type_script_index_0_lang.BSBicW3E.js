import{c as N}from"./material-dropdown.Dm-6Fo-H.js";const Y=document.getElementById("app");Y.innerHTML=`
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
    `;const S=n=>document.getElementById(n),D=N({container:document.getElementById("matDropdown"),onSelect:()=>{}});function j(n,g,l,i,$,P){const e=Math.floor(n/l),s=Math.floor(g/i),v=e*s,b=n-e*l,m=g,p=e*l,h=g-s*i,x=Math.floor(b/l)*Math.floor(m/i),w=Math.floor(b/i)*Math.floor(m/l),y=Math.max(x,w),t=w>x,o=Math.floor(p/l)*Math.floor(h/i),B=Math.floor(p/i)*Math.floor(h/l),u=Math.max(o,B),k=B>o,a=v+y+u,d=[];if(b>0)if(y>0){const A=t?i:l,W=t?l:i,H=Math.floor(b/A),I=Math.floor(m/W),T=H*A,O=I*W,R=b-T,E=g-O;R>0&&d.push({label:"Right Side Piece",length:R,width:O,qty:1}),E>0&&d.push({label:"Right Bottom Strip",length:b,width:E,qty:1})}else d.push({label:"Right Strip",length:b,width:g,qty:1});if(h>0)if(u>0){const A=k?i:l,W=k?l:i,H=Math.floor(p/A),I=Math.floor(h/W),T=H*A,O=I*W,R=p-T,E=h-O;E>0&&d.push({label:"Bottom Strip",length:p,width:E,qty:1}),R>0&&d.push({label:"Bottom End Piece",length:R,width:O,qty:1})}else d.push({label:"Bottom Strip",length:p,width:h,qty:1});const r=n*g*$/1e9*P,q=l*i*$/1e9*P,c=a*q,f=r-c,M=c/r*100,z=100-M;return{totalBlanks:a,primaryBlanks:v,rightBlanks:y,bottomBlanks:u,sheetWeight:r,blankWeight:q,outputWeight:c,scrapWeight:f,yieldPct:M,scrapPct:z,scrapPieces:d,layout:{along:e,across:s,blankL:l,blankW:i,rightW:b,rightH:m,bottomW:p,bottomH:h,rightBlanks:y,bottomBlanks:u,rightRotated:t,bottomRotated:k}}}S("calcBtn").addEventListener("click",()=>{const n=+S("sheetL").value,g=+S("sheetW").value,l=+S("thickness").value,i=+S("blankL").value,$=+S("blankW").value;D.getName();let P=D.getDensity();if(!n||!g||!l||!i||!$||!P){alert("Please fill in all fields.");return}const e=j(n,g,i,$,l,P),s=j(n,g,$,i,l,P),v=c=>c.reduce((f,M)=>Math.max(f,M.length*M.width),0),b=c=>c.length?c.reduce((f,M)=>M.length*M.width>f.length*f.width?M:f,c[0]):{length:0,width:0},m=e.scrapPieces.length,p=s.scrapPieces.length,h=v(e.scrapPieces),x=v(s.scrapPieces),w=b(e.scrapPieces),y=b(s.scrapPieces);e.yieldPct===s.yieldPct&&(m<p||p<m||Math.max(w.length,w.width)>Math.max(y.length,y.width)||Math.max(y.length,y.width)>Math.max(w.length,w.width));let t="TIE",o="Both layouts are equivalent.";e.yieldPct>s.yieldPct?(t="A",o="Option A provides better material utilization."):s.yieldPct>e.yieldPct?(t="B",o="Option B provides better material utilization."):e.scrapPct<s.scrapPct?(t="A",o="Option A produces less scrap."):s.scrapPct<e.scrapPct?(t="B",o="Option B produces less scrap."):e.totalBlanks>s.totalBlanks?(t="A",o="Option A produces more blanks."):s.totalBlanks>e.totalBlanks?(t="B",o="Option B produces more blanks."):m<p?(t="A",o="Option A generates fewer scrap pieces and better scrap recovery."):p<m?(t="B",o="Option B generates fewer scrap pieces and better scrap recovery."):h>x?(t="A",o="Option A produces larger reusable remnants."):x>h&&(t="B",o="Option B produces larger reusable remnants.");const B=t==="TIE"?"":(t==="A"||t==="B")&&(m!==p||h!==x)&&e.yieldPct===s.yieldPct&&e.totalBlanks===s.totalBlanks?" — Better Scrap Recovery":"",u=t==="B"?s:e,k=S("results");k.classList.remove("hidden");const a=(c,f=2)=>c.toFixed(f),d=(c,f)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${c}</h3>${f}</div>`,r=(c,f)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${c}</span><span class="font-medium text-sm">${f}</span></div>`,q=t==="TIE"?`<div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">⭐</span>
            <div>
              <p class="font-semibold text-blue-400">Both Layouts Are Equally Efficient</p>
              <p class="text-sm text-text-muted mt-1">${o}</p>
            </div>
          </div>`:`<div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
            <span class="text-2xl">✅</span>
            <div>
              <p class="font-semibold text-success">Recommended: Option ${t}${B}</p>
              <p class="text-sm text-text-muted mt-1">${o}</p>
            </div>
          </div>`;k.innerHTML=`
        ${q}

        <div class="grid sm:grid-cols-2 gap-4">
          ${d("Production Summary",`
            ${r("Recommended Layout",t==="TIE"?"Equal Efficiency":`Option ${t}`)}
            ${r("Total Blanks",`${u.totalBlanks}`)}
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
            ${r("Largest Scrap — B",`${x>0?a(x/1e6,4)+" m²":"—"}`)}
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
      `});function C(n,g,l,i,$,P,e){const v=g/n*100,b=l/n*100,m=i/n*100;let p="";for(let t=0;t<$;t++)for(let o=0;o<P;o++)p+=`<rect x="${t*b}" y="${o*m}" width="${b}" height="${m}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const h=$*b;if(e.rightBlanks>0){const t=e.rightRotated?i:l,o=e.rightRotated?l:i,B=t/n*100,u=o/n*100,k=Math.floor(e.rightW/t),a=Math.floor(e.rightH/o);for(let d=0;d<k;d++)for(let r=0;r<a;r++)p+=`<rect x="${h+d*B}" y="${r*u}" width="${B}" height="${u}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const x=P*m;if(e.bottomBlanks>0){const t=e.bottomRotated?i:l,o=e.bottomRotated?l:i,B=t/n*100,u=o/n*100,k=Math.floor(e.bottomW/t),a=Math.floor(e.bottomH/o);for(let d=0;d<k;d++)for(let r=0;r<a;r++)p+=`<rect x="${d*B}" y="${x+r*u}" width="${B}" height="${u}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const w=100-h,y=v-x;return`<svg viewBox="0 0 100 ${v}" class="w-full h-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sheet metal nesting layout visualization showing blank arrangement on sheet">
        <rect x="0" y="0" width="100" height="${v}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${p}
        ${w>.5?`<rect x="${h}" y="0" width="${w}" height="${v}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${y>.5?`<rect x="0" y="${x}" width="${$*b}" height="${y}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
