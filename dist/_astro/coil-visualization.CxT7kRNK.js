const m={steel:{base:"#6b7280",light:"#9ca3af",dark:"#374151",shine:"#d1d5db"},galv:{base:"#8b99a8",light:"#c4cdd6",dark:"#5a6a7a",shine:"#e8edf2"},stainless:{base:"#94a3b8",light:"#cbd5e1",dark:"#475569",shine:"#f1f5f9"},aluminium:{base:"#a8b5c4",light:"#d4dce6",dark:"#6b7d8f",shine:"#f0f4f8"},copper:{base:"#c77b4a",light:"#e8a87c",dark:"#8b4513",shine:"#f4c794"},brass:{base:"#c5a847",light:"#e6d06c",dark:"#8b7a1e",shine:"#f5e89a"}};function W(h){if(!h)return m.steel;const a=h.toLowerCase();return a.includes("copper")?m.copper:a.includes("brass")?m.brass:a.includes("al ")||a.includes("alumin")?m.aluminium:a.includes("ss")||a.includes("stainless")?m.stainless:a.includes("gi")||a.includes("eg")||a.includes("ga")||a.includes("galv")?m.galv:m.steel}function j({container:h,highlight:a="none"}){let s={od:0,id:0,width:0},L=a;h.innerHTML='<div class="coil-vis-wrap" style="position:relative;width:100%;"><div class="coil-vis-tooltip" style="display:none;position:absolute;z-index:50;background:#1c2128;border:1px solid #30363d;border-radius:8px;padding:8px 12px;font-size:12px;color:#e6edf3;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);white-space:nowrap;"></div><div class="coil-vis-svg"></div></div>';const S=h.querySelector(".coil-vis-wrap"),x=h.querySelector(".coil-vis-tooltip"),_=h.querySelector(".coil-vis-svg");function b(){const n=W(s.material),C=s.od||180,G=s.id||50,I=s.width||120,D=80/Math.max(C/2,1),i=C/2*D,l=G/2*D,o=Math.min(Math.max(I*D*.22,16),45),e=155,t=82,d=`coil_${Date.now()}`,k="#1a73e8",w="#8b949e",r=$=>L===$,u=Math.min(Math.floor((i-l)/3),12);let z="";for(let $=0;$<u;$++){const y=l+(i-l)*($/u),c=.15+$%2*.08;z+=`<circle cx="${e}" cy="${t}" r="${y}" fill="none" stroke="${n.dark}" stroke-width="0.5" opacity="${c}"/>`}const H=r("od")?'class="coil-dim-active"':"",E=r("id")?'class="coil-dim-active"':"",O=r("width")?'class="coil-dim-active"':"",R=r("thickness")?'class="coil-dim-active"':"",f=r("od")?k:w,M=r("id")?k:w,p=r("width")?k:w,g=r("thickness")?k:w,q=s.od?`${s.od} mm`:"OD",B=s.id?`${s.id} mm`:"ID",P=s.width?`${s.width} mm`:"Width";_.innerHTML=`<svg viewBox="0 0 310 185" class="w-full h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3D coil visualization showing dimensions">
      <defs>
        <!-- Metallic gradient for coil body -->
        <radialGradient id="${d}_metal" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${n.shine}"/>
          <stop offset="40%" stop-color="${n.light}"/>
          <stop offset="75%" stop-color="${n.base}"/>
          <stop offset="100%" stop-color="${n.dark}"/>
        </radialGradient>
        <!-- Inner hole gradient -->
        <radialGradient id="${d}_hole" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0d1117"/>
          <stop offset="80%" stop-color="#161b22"/>
          <stop offset="100%" stop-color="${n.dark}"/>
        </radialGradient>
        <!-- Side gradient for 3D depth -->
        <linearGradient id="${d}_side" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${n.base}"/>
          <stop offset="50%" stop-color="${n.dark}"/>
          <stop offset="100%" stop-color="${n.base}" stop-opacity="0.7"/>
        </linearGradient>
        <!-- Shadow filter -->
        <filter id="${d}_shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="2" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
        </filter>
        <!-- Glow filter for active dimension -->
        <filter id="${d}_glow">
          <feGaussianBlur stdDeviation="2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- Drop shadow ellipse -->
      <ellipse cx="${e+3}" cy="${t+o+8}" rx="${i*.85}" ry="${i*.22}" fill="#000" opacity="0.2"/>

      <!-- 3D Side/Depth (cylinder side) -->
      <path d="M${e-i},${t} L${e-i},${t+o} A${i},${i*.25} 0 0,0 ${e+i},${t+o} L${e+i},${t} A${i},${i*.25} 0 0,1 ${e-i},${t}" fill="url(#${d}_side)" stroke="${n.dark}" stroke-width="0.5"/>

      <!-- Inner hole side depth -->
      <path d="M${e-l},${t} L${e-l},${t+o} A${l},${l*.25} 0 0,0 ${e+l},${t+o} L${e+l},${t}" fill="#0d1117" opacity="0.8" stroke="${n.dark}" stroke-width="0.3"/>

      <!-- Bottom ellipse rim -->
      <ellipse cx="${e}" cy="${t+o}" rx="${i}" ry="${i*.25}" fill="${n.dark}" stroke="${n.dark}" stroke-width="0.5" opacity="0.5"/>

      <!-- Top face (main coil face) -->
      <ellipse cx="${e}" cy="${t}" rx="${i}" ry="${i*.25}" fill="url(#${d}_metal)" stroke="${n.dark}" stroke-width="1" filter="url(#${d}_shadow)"/>

      <!-- Concentric wraps on top face -->
      ${Array.from({length:u},($,y)=>{const c=l+(i-l)*(y/u);return`<ellipse cx="${e}" cy="${t}" rx="${c}" ry="${c*.25}" fill="none" stroke="${n.dark}" stroke-width="0.4" opacity="${.2+y%2*.1}"/>`}).join("")}

      <!-- Inner mandrel hole -->
      <ellipse cx="${e}" cy="${t}" rx="${l}" ry="${l*.25}" fill="url(#${d}_hole)" stroke="${n.dark}" stroke-width="0.8"/>

      <!-- Highlight ring on top -->
      <ellipse cx="${e}" cy="${t}" rx="${(i+l)/2}" ry="${(i+l)/2*.25}" fill="none" stroke="${n.shine}" stroke-width="0.5" opacity="0.3"/>

      <!-- OD Dimension Line -->
      <g ${H} data-dim="od" style="cursor:pointer;">
        ${r("od")?`<line x1="${e-i}" y1="${t+o+28}" x2="${e+i}" y2="${t+o+28}" stroke="${f}" stroke-width="2" filter="url(#${d}_glow)"/>`:""}
        <line x1="${e-i}" y1="${t+o+28}" x2="${e+i}" y2="${t+o+28}" stroke="${f}" stroke-width="${r("od")?2:1}"/>
        <line x1="${e-i}" y1="${t+o+22}" x2="${e-i}" y2="${t+o+34}" stroke="${f}" stroke-width="1"/>
        <line x1="${e+i}" y1="${t+o+22}" x2="${e+i}" y2="${t+o+34}" stroke="${f}" stroke-width="1"/>
        <polygon points="${e-i+5},${t+o+26} ${e-i},${t+o+28} ${e-i+5},${t+o+30}" fill="${f}"/>
        <polygon points="${e+i-5},${t+o+26} ${e+i},${t+o+28} ${e+i-5},${t+o+30}" fill="${f}"/>
        <text x="${e}" y="${t+o+44}" text-anchor="middle" fill="${f}" font-size="10" font-weight="${r("od")?"bold":"normal"}" font-family="Inter,sans-serif">${q}</text>
      </g>

      <!-- ID Dimension Line -->
      <g ${E} data-dim="id" style="cursor:pointer;">
        ${r("id")?`<line x1="${e-l}" y1="${t}" x2="${e+l}" y2="${t}" stroke="${M}" stroke-width="2" filter="url(#${d}_glow)"/>`:""}
        <line x1="${e-l}" y1="${t}" x2="${e+l}" y2="${t}" stroke="${M}" stroke-width="${r("id")?2:1}" stroke-dasharray="${r("id")?"none":"4,2"}"/>
        <text x="${e}" y="${t-6}" text-anchor="middle" fill="${M}" font-size="9" font-weight="${r("id")?"bold":"normal"}" font-family="Inter,sans-serif">${B}</text>
      </g>

      <!-- Width Dimension Line (vertical/depth) -->
      <g ${O} data-dim="width" style="cursor:pointer;">
        ${r("width")?`<line x1="${e+i+18}" y1="${t}" x2="${e+i+18}" y2="${t+o}" stroke="${p}" stroke-width="2" filter="url(#${d}_glow)"/>`:""}
        <line x1="${e+i+18}" y1="${t}" x2="${e+i+18}" y2="${t+o}" stroke="${p}" stroke-width="${r("width")?2:1}"/>
        <line x1="${e+i+12}" y1="${t}" x2="${e+i+24}" y2="${t}" stroke="${p}" stroke-width="1"/>
        <line x1="${e+i+12}" y1="${t+o}" x2="${e+i+24}" y2="${t+o}" stroke="${p}" stroke-width="1"/>
        <polygon points="${e+i+16},${t+5} ${e+i+18},${t} ${e+i+20},${t+5}" fill="${p}"/>
        <polygon points="${e+i+16},${t+o-5} ${e+i+18},${t+o} ${e+i+20},${t+o-5}" fill="${p}"/>
        <text x="${e+i+30}" y="${t+o/2+3}" fill="${p}" font-size="9" font-weight="${r("width")?"bold":"normal"}" font-family="Inter,sans-serif">${P}</text>
      </g>

      <!-- Thickness indicator (radial) -->
      ${s.thickness||r("thickness")?`
      <g ${R} data-dim="thickness" style="cursor:pointer;">
        <line x1="${e}" y1="${t-l*.25}" x2="${e}" y2="${t-i*.25}" stroke="${g}" stroke-width="${r("thickness")?2.5:1.5}" ${r("thickness")?`filter="url(#${d}_glow)"`:""}/>
        <polygon points="${e-3},${t-l*.25-4} ${e},${t-l*.25} ${e+3},${t-l*.25-4}" fill="${g}"/>
        <polygon points="${e-3},${t-i*.25+4} ${e},${t-i*.25} ${e+3},${t-i*.25+4}" fill="${g}"/>
        <text x="${e+8}" y="${t-(l+i)*.25/2+2}" fill="${g}" font-size="9" font-weight="${r("thickness")?"bold":"normal"}" font-family="Inter,sans-serif">${s.thickness?s.thickness.toFixed(2)+" mm":"t"}</text>
      </g>`:""}
    </svg>
    <style>
      .coil-dim-active line, .coil-dim-active text { transition: all 0.3s ease; }
      .coil-vis-svg svg { transition: all 0.4s ease; }
      @keyframes coilPulse { 0%,100%{ opacity:1; } 50%{ opacity:0.6; } }
      .coil-dim-active { animation: coilPulse 2s ease-in-out infinite; }
    </style>`,_.querySelectorAll("[data-dim]").forEach($=>{$.addEventListener("mouseenter",y=>{const c=$.dataset.dim,v={od:`Outside Diameter – The total outer diameter of the coil${s.od?": "+s.od+" mm":""}`,id:`Inside Diameter – The mandrel/core bore diameter${s.id?": "+s.id+" mm":""}`,width:`Strip Width – The width of the metal strip${s.width?": "+s.width+" mm":""}`,thickness:`Strip Thickness – Material gauge${s.thickness?": "+s.thickness.toFixed(3)+" mm":""}`};x.textContent=v[c]||"",x.style.display="block"}),$.addEventListener("mousemove",y=>{const c=S.getBoundingClientRect(),v=y;x.style.left=v.clientX-c.left+12+"px",x.style.top=v.clientY-c.top-30+"px"}),$.addEventListener("mouseleave",()=>{x.style.display="none"})})}function T(n){s={...s,...n},b()}function A(n){L=n||"none",b()}return b(),{update:T,setHighlight:A,getState:()=>s}}export{j as c};
