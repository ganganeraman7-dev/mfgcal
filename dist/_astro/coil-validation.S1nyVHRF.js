const w={steel:{base:"#6b7280",light:"#9ca3af",dark:"#374151",shine:"#d1d5db"},galv:{base:"#8b99a8",light:"#c4cdd6",dark:"#5a6a7a",shine:"#e8edf2"},stainless:{base:"#94a3b8",light:"#cbd5e1",dark:"#475569",shine:"#f1f5f9"},aluminium:{base:"#a8b5c4",light:"#d4dce6",dark:"#6b7d8f",shine:"#f0f4f8"},copper:{base:"#c77b4a",light:"#e8a87c",dark:"#8b4513",shine:"#f4c794"},brass:{base:"#c5a847",light:"#e6d06c",dark:"#8b7a1e",shine:"#f5e89a"}};function V(a){if(!a)return w.steel;const o=a.toLowerCase();return o.includes("copper")?w.copper:o.includes("brass")?w.brass:o.includes("al ")||o.includes("alumin")?w.aluminium:o.includes("ss")||o.includes("stainless")?w.stainless:o.includes("gi")||o.includes("eg")||o.includes("ga")||o.includes("galv")?w.galv:w.steel}function K({container:a,highlight:o="none"}){let e={od:0,id:0,width:0},n=o;a.innerHTML='<div class="coil-vis-wrap" style="position:relative;width:100%;"><div class="coil-vis-tooltip" style="display:none;position:absolute;z-index:50;background:#1c2128;border:1px solid #30363d;border-radius:8px;padding:8px 12px;font-size:12px;color:#e6edf3;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);white-space:nowrap;"></div><div class="coil-vis-svg"></div></div>';const l=a.querySelector(".coil-vis-wrap"),h=a.querySelector(".coil-vis-tooltip"),m=a.querySelector(".coil-vis-svg");function g(){const u=V(e.material),F=e.od||180,A=e.id||50,_=e.width||120,L=80/Math.max(F/2,1),s=F/2*L,c=A/2*L,r=Math.min(Math.max(_*L*.22,16),45),t=155,i=82,f=`coil_${Date.now()}`,D="#1a73e8",I="#8b949e",$=p=>n===p,C=Math.min(Math.floor((s-c)/3),12);let S="";for(let p=0;p<C;p++){const k=c+(s-c)*(p/C),y=.15+p%2*.08;S+=`<circle cx="${t}" cy="${i}" r="${k}" fill="none" stroke="${u.dark}" stroke-width="0.5" opacity="${y}"/>`}const E=$("od")?'class="coil-dim-active"':"",q=$("id")?'class="coil-dim-active"':"",G=$("width")?'class="coil-dim-active"':"",z=$("thickness")?'class="coil-dim-active"':"",v=$("od")?D:I,O=$("id")?D:I,x=$("width")?D:I,T=$("thickness")?D:I,H=e.od?`${e.od} mm`:"OD",P=e.id?`${e.id} mm`:"ID",N=e.width?`${e.width} mm`:"Width";m.innerHTML=`<svg viewBox="0 0 310 185" class="w-full h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3D coil visualization showing dimensions">
      <defs>
        <!-- Metallic gradient for coil body -->
        <radialGradient id="${f}_metal" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${u.shine}"/>
          <stop offset="40%" stop-color="${u.light}"/>
          <stop offset="75%" stop-color="${u.base}"/>
          <stop offset="100%" stop-color="${u.dark}"/>
        </radialGradient>
        <!-- Inner hole gradient -->
        <radialGradient id="${f}_hole" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0d1117"/>
          <stop offset="80%" stop-color="#161b22"/>
          <stop offset="100%" stop-color="${u.dark}"/>
        </radialGradient>
        <!-- Side gradient for 3D depth -->
        <linearGradient id="${f}_side" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${u.base}"/>
          <stop offset="50%" stop-color="${u.dark}"/>
          <stop offset="100%" stop-color="${u.base}" stop-opacity="0.7"/>
        </linearGradient>
        <!-- Shadow filter -->
        <filter id="${f}_shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="2" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
        </filter>
        <!-- Glow filter for active dimension -->
        <filter id="${f}_glow">
          <feGaussianBlur stdDeviation="2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- Drop shadow ellipse -->
      <ellipse cx="${t+3}" cy="${i+r+8}" rx="${s*.85}" ry="${s*.22}" fill="#000" opacity="0.2"/>

      <!-- 3D Side/Depth (cylinder side) -->
      <path d="M${t-s},${i} L${t-s},${i+r} A${s},${s*.25} 0 0,0 ${t+s},${i+r} L${t+s},${i} A${s},${s*.25} 0 0,1 ${t-s},${i}" fill="url(#${f}_side)" stroke="${u.dark}" stroke-width="0.5"/>

      <!-- Inner hole side depth -->
      <path d="M${t-c},${i} L${t-c},${i+r} A${c},${c*.25} 0 0,0 ${t+c},${i+r} L${t+c},${i}" fill="#0d1117" opacity="0.8" stroke="${u.dark}" stroke-width="0.3"/>

      <!-- Bottom ellipse rim -->
      <ellipse cx="${t}" cy="${i+r}" rx="${s}" ry="${s*.25}" fill="${u.dark}" stroke="${u.dark}" stroke-width="0.5" opacity="0.5"/>

      <!-- Top face (main coil face) -->
      <ellipse cx="${t}" cy="${i}" rx="${s}" ry="${s*.25}" fill="url(#${f}_metal)" stroke="${u.dark}" stroke-width="1" filter="url(#${f}_shadow)"/>

      <!-- Concentric wraps on top face -->
      ${Array.from({length:C},(p,k)=>{const y=c+(s-c)*(k/C);return`<ellipse cx="${t}" cy="${i}" rx="${y}" ry="${y*.25}" fill="none" stroke="${u.dark}" stroke-width="0.4" opacity="${.2+k%2*.1}"/>`}).join("")}

      <!-- Inner mandrel hole -->
      <ellipse cx="${t}" cy="${i}" rx="${c}" ry="${c*.25}" fill="url(#${f}_hole)" stroke="${u.dark}" stroke-width="0.8"/>

      <!-- Highlight ring on top -->
      <ellipse cx="${t}" cy="${i}" rx="${(s+c)/2}" ry="${(s+c)/2*.25}" fill="none" stroke="${u.shine}" stroke-width="0.5" opacity="0.3"/>

      <!-- OD Dimension Line -->
      <g ${E} data-dim="od" style="cursor:pointer;">
        ${$("od")?`<line x1="${t-s}" y1="${i+r+28}" x2="${t+s}" y2="${i+r+28}" stroke="${v}" stroke-width="2" filter="url(#${f}_glow)"/>`:""}
        <line x1="${t-s}" y1="${i+r+28}" x2="${t+s}" y2="${i+r+28}" stroke="${v}" stroke-width="${$("od")?2:1}"/>
        <line x1="${t-s}" y1="${i+r+22}" x2="${t-s}" y2="${i+r+34}" stroke="${v}" stroke-width="1"/>
        <line x1="${t+s}" y1="${i+r+22}" x2="${t+s}" y2="${i+r+34}" stroke="${v}" stroke-width="1"/>
        <polygon points="${t-s+5},${i+r+26} ${t-s},${i+r+28} ${t-s+5},${i+r+30}" fill="${v}"/>
        <polygon points="${t+s-5},${i+r+26} ${t+s},${i+r+28} ${t+s-5},${i+r+30}" fill="${v}"/>
        <text x="${t}" y="${i+r+44}" text-anchor="middle" fill="${v}" font-size="10" font-weight="${$("od")?"bold":"normal"}" font-family="Inter,sans-serif">${H}</text>
      </g>

      <!-- ID Dimension Line -->
      <g ${q} data-dim="id" style="cursor:pointer;">
        ${$("id")?`<line x1="${t-c}" y1="${i}" x2="${t+c}" y2="${i}" stroke="${O}" stroke-width="2" filter="url(#${f}_glow)"/>`:""}
        <line x1="${t-c}" y1="${i}" x2="${t+c}" y2="${i}" stroke="${O}" stroke-width="${$("id")?2:1}" stroke-dasharray="${$("id")?"none":"4,2"}"/>
        <text x="${t}" y="${i-6}" text-anchor="middle" fill="${O}" font-size="9" font-weight="${$("id")?"bold":"normal"}" font-family="Inter,sans-serif">${P}</text>
      </g>

      <!-- Width Dimension Line (vertical/depth) -->
      <g ${G} data-dim="width" style="cursor:pointer;">
        ${$("width")?`<line x1="${t+s+18}" y1="${i}" x2="${t+s+18}" y2="${i+r}" stroke="${x}" stroke-width="2" filter="url(#${f}_glow)"/>`:""}
        <line x1="${t+s+18}" y1="${i}" x2="${t+s+18}" y2="${i+r}" stroke="${x}" stroke-width="${$("width")?2:1}"/>
        <line x1="${t+s+12}" y1="${i}" x2="${t+s+24}" y2="${i}" stroke="${x}" stroke-width="1"/>
        <line x1="${t+s+12}" y1="${i+r}" x2="${t+s+24}" y2="${i+r}" stroke="${x}" stroke-width="1"/>
        <polygon points="${t+s+16},${i+5} ${t+s+18},${i} ${t+s+20},${i+5}" fill="${x}"/>
        <polygon points="${t+s+16},${i+r-5} ${t+s+18},${i+r} ${t+s+20},${i+r-5}" fill="${x}"/>
        <text x="${t+s+30}" y="${i+r/2+3}" fill="${x}" font-size="9" font-weight="${$("width")?"bold":"normal"}" font-family="Inter,sans-serif">${N}</text>
      </g>

      <!-- Thickness indicator (radial) -->
      ${e.thickness||$("thickness")?`
      <g ${z} data-dim="thickness" style="cursor:pointer;">
        <line x1="${t}" y1="${i-c*.25}" x2="${t}" y2="${i-s*.25}" stroke="${T}" stroke-width="${$("thickness")?2.5:1.5}" ${$("thickness")?`filter="url(#${f}_glow)"`:""}/>
        <polygon points="${t-3},${i-c*.25-4} ${t},${i-c*.25} ${t+3},${i-c*.25-4}" fill="${T}"/>
        <polygon points="${t-3},${i-s*.25+4} ${t},${i-s*.25} ${t+3},${i-s*.25+4}" fill="${T}"/>
        <text x="${t+8}" y="${i-(c+s)*.25/2+2}" fill="${T}" font-size="9" font-weight="${$("thickness")?"bold":"normal"}" font-family="Inter,sans-serif">${e.thickness?e.thickness.toFixed(2)+" mm":"t"}</text>
      </g>`:""}
    </svg>
    <style>
      .coil-dim-active line, .coil-dim-active text { transition: all 0.3s ease; }
      .coil-vis-svg svg { transition: all 0.4s ease; }
      @keyframes coilPulse { 0%,100%{ opacity:1; } 50%{ opacity:0.6; } }
      .coil-dim-active { animation: coilPulse 2s ease-in-out infinite; }
    </style>`,m.querySelectorAll("[data-dim]").forEach(p=>{p.addEventListener("mouseenter",k=>{const y=p.dataset.dim,M={od:`Outside Diameter – The total outer diameter of the coil${e.od?": "+e.od+" mm":""}`,id:`Inside Diameter – The mandrel/core bore diameter${e.id?": "+e.id+" mm":""}`,width:`Strip Width – The width of the metal strip${e.width?": "+e.width+" mm":""}`,thickness:`Strip Thickness – Material gauge${e.thickness?": "+e.thickness.toFixed(3)+" mm":""}`};h.textContent=M[y]||"",h.style.display="block"}),p.addEventListener("mousemove",k=>{const y=l.getBoundingClientRect(),M=k;h.style.left=M.clientX-y.left+12+"px",h.style.top=M.clientY-y.top-30+"px"}),p.addEventListener("mouseleave",()=>{h.style.display="none"})})}function W(u){e={...e,...u},g()}function R(u){n=u||"none",g()}return g(),{update:W,setHighlight:R,getState:()=>e}}const b={valid:!0,message:"",hint:"",suggestions:[]};function d(a,o,e){return{valid:!1,message:a,hint:o,suggestions:e}}function U(a,o,e,n){if(!a||!o||!e||!n)return b;if(o<=0||a<=0||e<=0||n<=0)return d("All values must be positive.","",["Check your inputs"]);const l=o*o-4*a*1e9/(Math.PI*e*n);if(l<=0)return d("The entered values are physically impossible. For the specified weight and dimensions, the calculated inner diameter would be negative or zero.","The coil cannot physically exist with these inputs.",["Increase OD","Reduce Weight","Increase Width"]);const h=Math.sqrt(l);return h>=o?d("Calculated ID would exceed the outer diameter — physically impossible.","",["Increase Weight","Reduce OD"]):{valid:!0,message:"",hint:`Estimated ID ≈ ${h.toFixed(0)} mm`,suggestions:[]}}function X(a,o,e,n){if(!a||!o||!e||!n)return b;if(o<=0||a<=0||e<=0||n<=0)return d("All values must be positive.","",["Check your inputs"]);const l=Math.sqrt(4*a*1e9/(Math.PI*e*n)+o*o);return!isFinite(l)||l<=0?d("The entered values produce an invalid outer diameter.","The coil cannot physically exist with these inputs.",["Reduce Weight","Increase Width"]):l<=o?d("Calculated OD would be less than or equal to ID — physically impossible.","",["Increase Weight","Reduce ID"]):l>3e3?d("Calculated OD exceeds 3000 mm — unrealistically large for a metal coil.","Typical coil OD ranges from 800–2200 mm.",["Reduce Weight","Increase Width","Increase ID"]):{valid:!0,message:"",hint:`Estimated OD ≈ ${l.toFixed(0)} mm`,suggestions:[]}}function Y(a,o,e,n,l){if(!a||!o||!e||!n||!l)return b;if(a<=0||o<=0||e<=0||n<=0||l<=0)return d("All values must be positive.","",["Check your inputs"]);if(e>=o)return d("Inner diameter must be less than outer diameter.","ID cannot be equal to or greater than OD.",["Reduce ID","Increase OD"]);const h=a*4e9/(Math.PI*(o*o-e*e)*n*l);return!isFinite(h)||h<=0?d("The entered values produce an invalid thickness.","",["Verify Weight, OD, and ID values"]):h<.05?d(`Calculated thickness is ${h.toFixed(4)} mm — unrealistically thin for sheet metal.`,"Typical strip thickness ranges from 0.1 mm to 25 mm.",["Reduce Weight","Increase OD or reduce ID"]):h>30?d(`Calculated thickness is ${h.toFixed(1)} mm — unrealistically thick for a coiled strip.`,"Strip thicker than ~25 mm cannot be coiled.",["Increase Weight","Reduce OD or increase ID","Increase Width"]):{valid:!0,message:"",hint:`Estimated thickness ≈ ${h.toFixed(2)} mm`,suggestions:[]}}function J(a,o,e,n){if(!a||!o||!e||!n)return b;if(a<=0||o<=0||e<=0||n<=0)return d("All values must be positive.","",["Check your inputs"]);if(e>=o)return d("Inner diameter must be less than outer diameter.","ID cannot be equal to or greater than OD.",["Reduce ID","Increase OD"]);const l=a*4e9/(Math.PI*(o*o-e*e)*n);return!isFinite(l)||l<=0?d("The entered values produce an invalid width.","",["Verify Weight, OD, and ID values"]):l>3e3?d(`Calculated width is ${l.toFixed(0)} mm — exceeds maximum mill width.`,"Typical coil width ranges from 20–2500 mm.",["Reduce Weight","Increase OD"]):{valid:!0,message:"",hint:`Estimated width ≈ ${l.toFixed(0)} mm`,suggestions:[]}}function Q(a,o,e,n){if(!a||!o||!e||!n)return b;if(a<=0||o<=0||e<=0||n<=0)return d("All values must be positive.","",["Check your inputs"]);const l=a/(e/1e3*o/1e3*n);return!isFinite(l)||l<=0?d("The entered values produce an invalid coil length.","",["Verify Weight, Thickness, and Width"]):l>5e4?d(`Calculated length is ${(l/1e3).toFixed(1)} km — unusually long. Verify inputs.`,"Typical coil lengths range from 50–15,000 m.",["Reduce Weight","Increase Thickness or Width"]):l<1?d(`Calculated length is ${(l*1e3).toFixed(0)} mm — too short to form a coil.`,"A coil requires at least several meters of strip.",["Increase Weight","Reduce Thickness or Width"]):{valid:!0,message:"",hint:`Estimated length ≈ ${l.toFixed(0)} m`,suggestions:[]}}function Z(a,o,e,n){if(!a||!o||!e||!n)return b;if(a<=0||o<=0||e<=0||n<=0)return d("All values must be positive.","",["Check your inputs"]);if(o>=a)return d("Inner diameter must be less than outer diameter.","ID cannot be equal to or greater than OD.",["Reduce ID","Increase OD"]);const l=Math.PI*(a*a-o*o)*e*n/4e9;return!isFinite(l)||l<=0?d("The entered values produce an invalid weight.","",["Verify OD, ID, and Width values"]):l>5e4?d(`Calculated weight is ${(l/1e3).toFixed(1)} tons — unusually heavy.`,"Typical coils weigh 1–30 tons.",["Reduce OD","Increase ID","Reduce Width"]):{valid:!0,message:"",hint:`Estimated weight ≈ ${l.toFixed(0)} kg`,suggestions:[]}}function ee(a){const{container:o,calcBtn:e}=a,n=document.createElement("div");n.id="validationMsg",n.className="coil-validation-msg hidden",o.appendChild(n);function l(m){if(!m.message&&!m.hint){n.classList.add("hidden"),n.className="coil-validation-msg hidden",e.disabled=!1,e.classList.remove("opacity-50","cursor-not-allowed");return}if(n.classList.remove("hidden"),m.valid)n.className="coil-validation-msg coil-valid",n.innerHTML=`<span class="coil-validation-icon">✓</span> ${m.hint}`,e.disabled=!1,e.classList.remove("opacity-50","cursor-not-allowed");else{n.className="coil-validation-msg coil-invalid";let g=`<span class="coil-validation-icon">⚠</span> <strong>${m.message}</strong>`;m.hint&&(g+=`<br><span class="coil-validation-hint">${m.hint}</span>`),m.suggestions.length&&(g+='<ul class="coil-validation-suggestions">',m.suggestions.forEach(W=>{g+=`<li>• ${W}</li>`}),g+="</ul>"),n.innerHTML=g,e.disabled=!0,e.classList.add("opacity-50","cursor-not-allowed")}}function h(){n.classList.add("hidden"),n.className="coil-validation-msg hidden",e.disabled=!1,e.classList.remove("opacity-50","cursor-not-allowed")}return{update:l,clear:h}}export{ee as a,Q as b,K as c,X as d,Y as e,Z as f,J as g,U as v};
