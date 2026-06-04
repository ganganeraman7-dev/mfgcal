const z=[{group:"Carbon Steel",items:[{name:"CRCA",density:7850},{name:"HRPO",density:7850},{name:"HR",density:7850},{name:"MS",density:7850},{name:"IS2062",density:7850}]},{group:"Galvanized Steel",items:[{name:"GI",density:7850},{name:"Electro Galvanized",density:7850}]},{group:"Stainless Steel",items:[{name:"SS202",density:7930},{name:"SS304",density:8e3},{name:"SS304L",density:8e3},{name:"SS316",density:8e3},{name:"SS316L",density:8e3},{name:"SS430",density:7750}]},{group:"Aluminium",items:[{name:"Aluminium 1050",density:2700},{name:"Aluminium 5052",density:2680},{name:"Aluminium 6061",density:2700},{name:"Aluminium 6082",density:2700}]},{group:"Copper",items:[{name:"Copper",density:8960}]},{group:"Brass",items:[{name:"Brass",density:8500}]},{group:"Other Materials",items:[{name:"Zinc",density:7140},{name:"Titanium",density:4500},{name:"Nickel",density:8900}]},{group:"Custom",items:[{name:"Custom Density",density:0}]}],G=document.getElementById("app");G.innerHTML=`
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
            <select id="material" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary">
              ${z.map(s=>`<optgroup label="${s.group}">${s.items.map(i=>`<option value="${i.density}" data-name="${i.name}">${i.name} (${i.density||"?"} kg/m³)</option>`).join("")}</optgroup>`).join("")}
            </select>
            <label id="customDensityWrap" class="hidden block"><span class="text-sm text-text-muted">Custom Density (kg/m³)</span>
              <input id="customDensity" type="number" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 7850" />
            </label>
          </div>

          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-medium py-3 rounded-lg transition-colors">Calculate</button>
        </div>

        <!-- Results Panel -->
        <div id="results" class="hidden space-y-8"></div>
      </div>
    `;const $=s=>document.getElementById(s),R=$("material"),I=$("customDensityWrap");R.addEventListener("change",()=>{const s=R.options[R.selectedIndex];I.classList.toggle("hidden",s.dataset.name!=="Custom Density"),I.classList.toggle("block",s.dataset.name==="Custom Density")});function T(s,i,o,l,f,v){const d=Math.floor(s/o),c=Math.floor(i/l),r=d*c,e=s-d*o,p=i,u=d*o,t=i-c*l,h=Math.floor(e/o)*Math.floor(p/l),m=Math.floor(e/l)*Math.floor(p/o),a=Math.max(h,m),n=m>h,g=Math.floor(u/o)*Math.floor(t/l),w=Math.floor(u/l)*Math.floor(t/o),y=Math.max(g,w),k=w>g,B=r+a+y,b=[];if(e>0)if(a>0){const S=n?l:o,M=n?o:l,H=Math.floor(e/S),O=Math.floor(p/M),D=H*S,W=O*M,P=e-D,A=i-W;P>0&&b.push({label:"Right Side Piece",length:P,width:W,qty:1}),A>0&&b.push({label:"Right Bottom Strip",length:e,width:A,qty:1})}else b.push({label:"Right Strip",length:e,width:i,qty:1});if(t>0)if(y>0){const S=k?l:o,M=k?o:l,H=Math.floor(u/S),O=Math.floor(t/M),D=H*S,W=O*M,P=u-D,A=t-W;A>0&&b.push({label:"Bottom Strip",length:u,width:A,qty:1}),P>0&&b.push({label:"Bottom End Piece",length:P,width:W,qty:1})}else b.push({label:"Bottom Strip",length:u,width:t,qty:1});const x=s*i*f/1e9*v,j=o*l*f/1e9*v,C=B*j,N=x-C,q=C/x*100,Y=100-q;return{totalBlanks:B,primaryBlanks:r,rightBlanks:a,bottomBlanks:y,sheetWeight:x,blankWeight:j,outputWeight:C,scrapWeight:N,yieldPct:q,scrapPct:Y,scrapPieces:b,layout:{along:d,across:c,blankL:o,blankW:l,rightW:e,rightH:p,bottomW:u,bottomH:t,rightBlanks:a,bottomBlanks:y,rightRotated:n,bottomRotated:k}}}$("calcBtn").addEventListener("click",()=>{const s=+$("sheetL").value,i=+$("sheetW").value,o=+$("thickness").value,l=+$("blankL").value,f=+$("blankW").value,v=R.options[R.selectedIndex];let d=+v.value;if(v.dataset.name==="Custom Density"&&(d=+$("customDensity").value),!s||!i||!o||!l||!f||!d){alert("Please fill in all fields.");return}const c=T(s,i,l,f,o,d),r=T(s,i,f,l,o,d);let e="A";(r.totalBlanks>c.totalBlanks||r.totalBlanks===c.totalBlanks&&r.yieldPct>c.yieldPct)&&(e="B");const p=e==="A"?c:r,u=$("results");u.classList.remove("hidden");const t=(a,n=2)=>a.toFixed(n),h=(a,n)=>`<div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${a}</h3>${n}</div>`,m=(a,n)=>`<div class="flex justify-between py-1.5 border-b border-border last:border-0"><span class="text-text-muted text-sm">${a}</span><span class="font-medium text-sm">${n}</span></div>`;u.innerHTML=`
        <!-- Recommendation Badge -->
        <div class="bg-success/10 border border-success/30 rounded-xl p-5 flex items-start gap-3">
          <span class="text-2xl">✅</span>
          <div>
            <p class="font-semibold text-success">Recommended: Option ${e}</p>
            <p class="text-sm text-text-muted mt-1">Highest Yield • Lowest Scrap • Maximum Production Output</p>
          </div>
        </div>

        <!-- Dashboard Cards -->
        <div class="grid sm:grid-cols-2 gap-4">
          ${h("Production Summary",`
            ${m("Recommended Layout",`Option ${e}`)}
            ${m("Total Blanks",`${p.totalBlanks}`)}
          `)}
          ${h("Yield Analysis",`
            ${m("Material Utilization",`${t(p.yieldPct)}%`)}
            ${m("Scrap",`${t(p.scrapPct)}%`)}
          `)}
          ${h("Weight Analysis",`
            ${m("Input Weight",`${t(p.sheetWeight)} kg`)}
            ${m("Output Weight",`${t(p.outputWeight)} kg`)}
            ${m("Scrap Weight",`${t(p.scrapWeight)} kg`)}
            ${m("Blank Weight",`${t(p.blankWeight,4)} kg`)}
          `)}
          ${h("Scrap Pieces — Option A",`
            ${c.scrapPieces.map(a=>m(`${a.label} (×${a.qty})`,`${t(a.length,1)} × ${t(a.width,1)} mm`)).join("")}
            ${c.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
          ${h("Scrap Pieces — Option B",`
            ${r.scrapPieces.map(a=>m(`${a.label} (×${a.qty})`,`${t(a.length,1)} × ${t(a.width,1)} mm`)).join("")}
            ${r.scrapPieces.length===0?'<p class="text-sm text-text-muted">No measurable scrap</p>':""}
          `)}
        </div>

        <!-- Comparison Table -->
        <div class="bg-surface-card border border-border rounded-xl p-5">
          <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Option Comparison</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="border-b border-border text-left text-text-muted">
                <th class="py-2 pr-4">Metric</th><th class="py-2 pr-4">Option A</th><th class="py-2">Option B</th>
              </tr></thead>
              <tbody>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Total Blanks</td><td class="py-2 pr-4 ${e==="A"?"text-success font-semibold":""}">${c.totalBlanks}</td><td class="py-2 ${e==="B"?"text-success font-semibold":""}">${r.totalBlanks}</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Yield</td><td class="py-2 pr-4 ${e==="A"?"text-success font-semibold":""}">${t(c.yieldPct)}%</td><td class="py-2 ${e==="B"?"text-success font-semibold":""}">${t(r.yieldPct)}%</td></tr>
                <tr class="border-b border-border"><td class="py-2 pr-4 text-text-muted">Scrap</td><td class="py-2 pr-4">${t(c.scrapPct)}%</td><td class="py-2">${t(r.scrapPct)}%</td></tr>
                <tr><td class="py-2 pr-4 text-text-muted">Scrap Weight</td><td class="py-2 pr-4">${t(c.scrapWeight)} kg</td><td class="py-2">${t(r.scrapWeight)} kg</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Visual Nesting -->
        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-surface-card border ${e==="A"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option A ${e==="A"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${E(s,i,c.layout.blankL,c.layout.blankW,c.layout.along,c.layout.across,c.layout)}</div>
          </div>
          <div class="bg-surface-card border ${e==="B"?"border-success":"border-border"} rounded-xl p-5">
            <h3 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">Option B ${e==="B"?'<span class="text-success ml-2">★ Recommended</span>':""}</h3>
            <div class="aspect-[4/3] relative">${E(s,i,r.layout.blankL,r.layout.blankW,r.layout.along,r.layout.across,r.layout)}</div>
          </div>
        </div>
      `});function E(s,i,o,l,f,v,d){const r=i/s*100,e=o/s*100,p=l/s*100;let u="";for(let n=0;n<f;n++)for(let g=0;g<v;g++)u+=`<rect x="${n*e}" y="${g*p}" width="${e}" height="${p}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`;const t=f*e;if(d.rightBlanks>0){const n=d.rightRotated?l:o,g=d.rightRotated?o:l,w=n/s*100,y=g/s*100,k=Math.floor(d.rightW/n),B=Math.floor(d.rightH/g);for(let b=0;b<k;b++)for(let x=0;x<B;x++)u+=`<rect x="${t+b*w}" y="${x*y}" width="${w}" height="${y}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const h=v*p;if(d.bottomBlanks>0){const n=d.bottomRotated?l:o,g=d.bottomRotated?o:l,w=n/s*100,y=g/s*100,k=Math.floor(d.bottomW/n),B=Math.floor(d.bottomH/g);for(let b=0;b<k;b++)for(let x=0;x<B;x++)u+=`<rect x="${b*w}" y="${h+x*y}" width="${w}" height="${y}" fill="#00c853" fill-opacity="0.25" stroke="#00c853" stroke-width="0.3"/>`}const m=100-t,a=r-h;return`<svg viewBox="0 0 100 ${r}" class="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <rect x="0" y="0" width="100" height="${r}" fill="none" stroke="#444" stroke-width="0.5"/>
        ${u}
        ${m>.5?`<rect x="${t}" y="0" width="${m}" height="${r}" fill="#f44336" fill-opacity="0.08" stroke="#f44336" stroke-width="0.2" stroke-dasharray="1"/>`:""}
        ${a>.5?`<rect x="0" y="${h}" width="${f*e}" height="${a}" fill="#ff9800" fill-opacity="0.08" stroke="#ff9800" stroke-width="0.2" stroke-dasharray="1"/>`:""}
      </svg>`}
