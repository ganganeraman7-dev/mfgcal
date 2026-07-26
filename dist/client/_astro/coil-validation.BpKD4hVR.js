globalThis.process??={},globalThis.process.env??={};var e={steel:{base:`#6b7280`,light:`#9ca3af`,dark:`#374151`,shine:`#d1d5db`},galv:{base:`#8b99a8`,light:`#c4cdd6`,dark:`#5a6a7a`,shine:`#e8edf2`},stainless:{base:`#94a3b8`,light:`#cbd5e1`,dark:`#475569`,shine:`#f1f5f9`},aluminium:{base:`#a8b5c4`,light:`#d4dce6`,dark:`#6b7d8f`,shine:`#f0f4f8`},copper:{base:`#c77b4a`,light:`#e8a87c`,dark:`#8b4513`,shine:`#f4c794`},brass:{base:`#c5a847`,light:`#e6d06c`,dark:`#8b7a1e`,shine:`#f5e89a`}};function t(t){if(!t)return e.steel;let n=t.toLowerCase();return n.includes(`copper`)?e.copper:n.includes(`brass`)?e.brass:n.includes(`al `)||n.includes(`alumin`)?e.aluminium:n.includes(`ss`)||n.includes(`stainless`)?e.stainless:n.includes(`gi`)||n.includes(`eg`)||n.includes(`ga`)||n.includes(`galv`)?e.galv:e.steel}function n({container:e,highlight:n=`none`}){let r={od:0,id:0,width:0},i=n;e.innerHTML=`<div class="coil-vis-wrap" style="position:relative;width:100%;"><div class="coil-vis-tooltip" style="display:none;position:absolute;z-index:50;background:#1c2128;border:1px solid #30363d;border-radius:8px;padding:8px 12px;font-size:12px;color:#e6edf3;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);white-space:nowrap;"></div><div class="coil-vis-svg"></div></div>`;let a=e.querySelector(`.coil-vis-wrap`),o=e.querySelector(`.coil-vis-tooltip`),s=e.querySelector(`.coil-vis-svg`);function c(){let e=t(r.material),n=r.od||180,c=r.id||50,l=r.width||120,u=80/Math.max(n/2,1),d=n/2*u,f=c/2*u,p=Math.min(Math.max(l*u*.22,16),45),m=`coil_${Date.now()}`,h=`#1a73e8`,g=`#8b949e`,_=e=>i===e,v=Math.min(Math.floor((d-f)/3),12),y=``;for(let t=0;t<v;t++){let n=f+(d-f)*(t/v),r=.15+t%2*.08;y+=`<circle cx="155" cy="82" r="${n}" fill="none" stroke="${e.dark}" stroke-width="0.5" opacity="${r}"/>`}let b=_(`od`)?`class="coil-dim-active"`:``,x=_(`id`)?`class="coil-dim-active"`:``,S=_(`width`)?`class="coil-dim-active"`:``,C=_(`thickness`)?`class="coil-dim-active"`:``,w=_(`od`)?h:g,T=_(`id`)?h:g,E=_(`width`)?h:g,D=_(`thickness`)?h:g,O=r.od?`${r.od} mm`:`OD`,k=r.id?`${r.id} mm`:`ID`,A=r.width?`${r.width} mm`:`Width`;s.innerHTML=`<svg viewBox="0 0 310 185" class="w-full h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3D coil visualization showing dimensions">
      <defs>
        <!-- Metallic gradient for coil body -->
        <radialGradient id="${m}_metal" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${e.shine}"/>
          <stop offset="40%" stop-color="${e.light}"/>
          <stop offset="75%" stop-color="${e.base}"/>
          <stop offset="100%" stop-color="${e.dark}"/>
        </radialGradient>
        <!-- Inner hole gradient -->
        <radialGradient id="${m}_hole" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0d1117"/>
          <stop offset="80%" stop-color="#161b22"/>
          <stop offset="100%" stop-color="${e.dark}"/>
        </radialGradient>
        <!-- Side gradient for 3D depth -->
        <linearGradient id="${m}_side" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${e.base}"/>
          <stop offset="50%" stop-color="${e.dark}"/>
          <stop offset="100%" stop-color="${e.base}" stop-opacity="0.7"/>
        </linearGradient>
        <!-- Shadow filter -->
        <filter id="${m}_shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="2" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
        </filter>
        <!-- Glow filter for active dimension -->
        <filter id="${m}_glow">
          <feGaussianBlur stdDeviation="2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- Drop shadow ellipse -->
      <ellipse cx="158" cy="${82+p+8}" rx="${d*.85}" ry="${d*.22}" fill="#000" opacity="0.2"/>

      <!-- 3D Side/Depth (cylinder side) -->
      <path d="M${155-d},82 L${155-d},${82+p} A${d},${d*.25} 0 0,0 ${155+d},${82+p} L${155+d},82 A${d},${d*.25} 0 0,1 ${155-d},82" fill="url(#${m}_side)" stroke="${e.dark}" stroke-width="0.5"/>

      <!-- Inner hole side depth -->
      <path d="M${155-f},82 L${155-f},${82+p} A${f},${f*.25} 0 0,0 ${155+f},${82+p} L${155+f},82" fill="#0d1117" opacity="0.8" stroke="${e.dark}" stroke-width="0.3"/>

      <!-- Bottom ellipse rim -->
      <ellipse cx="155" cy="${82+p}" rx="${d}" ry="${d*.25}" fill="${e.dark}" stroke="${e.dark}" stroke-width="0.5" opacity="0.5"/>

      <!-- Top face (main coil face) -->
      <ellipse cx="155" cy="82" rx="${d}" ry="${d*.25}" fill="url(#${m}_metal)" stroke="${e.dark}" stroke-width="1" filter="url(#${m}_shadow)"/>

      <!-- Concentric wraps on top face -->
      ${Array.from({length:v},(t,n)=>{let r=f+(d-f)*(n/v);return`<ellipse cx="155" cy="82" rx="${r}" ry="${r*.25}" fill="none" stroke="${e.dark}" stroke-width="0.4" opacity="${.2+n%2*.1}"/>`}).join(``)}

      <!-- Inner mandrel hole -->
      <ellipse cx="155" cy="82" rx="${f}" ry="${f*.25}" fill="url(#${m}_hole)" stroke="${e.dark}" stroke-width="0.8"/>

      <!-- Highlight ring on top -->
      <ellipse cx="155" cy="82" rx="${(d+f)/2}" ry="${(d+f)/2*.25}" fill="none" stroke="${e.shine}" stroke-width="0.5" opacity="0.3"/>

      <!-- OD Dimension Line -->
      <g ${b} data-dim="od" style="cursor:pointer;">
        ${_(`od`)?`<line x1="${155-d}" y1="${82+p+28}" x2="${155+d}" y2="${82+p+28}" stroke="${w}" stroke-width="2" filter="url(#${m}_glow)"/>`:``}
        <line x1="${155-d}" y1="${82+p+28}" x2="${155+d}" y2="${82+p+28}" stroke="${w}" stroke-width="${_(`od`)?2:1}"/>
        <line x1="${155-d}" y1="${82+p+22}" x2="${155-d}" y2="${82+p+34}" stroke="${w}" stroke-width="1"/>
        <line x1="${155+d}" y1="${82+p+22}" x2="${155+d}" y2="${82+p+34}" stroke="${w}" stroke-width="1"/>
        <polygon points="${155-d+5},${82+p+26} ${155-d},${82+p+28} ${155-d+5},${82+p+30}" fill="${w}"/>
        <polygon points="${155+d-5},${82+p+26} ${155+d},${82+p+28} ${155+d-5},${82+p+30}" fill="${w}"/>
        <text x="155" y="${82+p+44}" text-anchor="middle" fill="${w}" font-size="10" font-weight="${_(`od`)?`bold`:`normal`}" font-family="Inter,sans-serif">${O}</text>
      </g>

      <!-- ID Dimension Line -->
      <g ${x} data-dim="id" style="cursor:pointer;">
        ${_(`id`)?`<line x1="${155-f}" y1="82" x2="${155+f}" y2="82" stroke="${T}" stroke-width="2" filter="url(#${m}_glow)"/>`:``}
        <line x1="${155-f}" y1="82" x2="${155+f}" y2="82" stroke="${T}" stroke-width="${_(`id`)?2:1}" stroke-dasharray="${_(`id`)?`none`:`4,2`}"/>
        <text x="155" y="76" text-anchor="middle" fill="${T}" font-size="9" font-weight="${_(`id`)?`bold`:`normal`}" font-family="Inter,sans-serif">${k}</text>
      </g>

      <!-- Width Dimension Line (vertical/depth) -->
      <g ${S} data-dim="width" style="cursor:pointer;">
        ${_(`width`)?`<line x1="${155+d+18}" y1="82" x2="${155+d+18}" y2="${82+p}" stroke="${E}" stroke-width="2" filter="url(#${m}_glow)"/>`:``}
        <line x1="${155+d+18}" y1="82" x2="${155+d+18}" y2="${82+p}" stroke="${E}" stroke-width="${_(`width`)?2:1}"/>
        <line x1="${155+d+12}" y1="82" x2="${155+d+24}" y2="82" stroke="${E}" stroke-width="1"/>
        <line x1="${155+d+12}" y1="${82+p}" x2="${155+d+24}" y2="${82+p}" stroke="${E}" stroke-width="1"/>
        <polygon points="${155+d+16},87 ${155+d+18},82 ${155+d+20},87" fill="${E}"/>
        <polygon points="${155+d+16},${82+p-5} ${155+d+18},${82+p} ${155+d+20},${82+p-5}" fill="${E}"/>
        <text x="${155+d+30}" y="${82+p/2+3}" fill="${E}" font-size="9" font-weight="${_(`width`)?`bold`:`normal`}" font-family="Inter,sans-serif">${A}</text>
      </g>

      <!-- Thickness indicator (radial) -->
      ${r.thickness||_(`thickness`)?`
      <g ${C} data-dim="thickness" style="cursor:pointer;">
        <line x1="155" y1="${82-f*.25}" x2="155" y2="${82-d*.25}" stroke="${D}" stroke-width="${_(`thickness`)?2.5:1.5}" ${_(`thickness`)?`filter="url(#${m}_glow)"`:``}/>
        <polygon points="152,${82-f*.25-4} 155,${82-f*.25} 158,${82-f*.25-4}" fill="${D}"/>
        <polygon points="152,${82-d*.25+4} 155,${82-d*.25} 158,${82-d*.25+4}" fill="${D}"/>
        <text x="163" y="${82-(f+d)*.25/2+2}" fill="${D}" font-size="9" font-weight="${_(`thickness`)?`bold`:`normal`}" font-family="Inter,sans-serif">${r.thickness?r.thickness.toFixed(2)+` mm`:`t`}</text>
      </g>`:``}
    </svg>
    <style>
      .coil-dim-active line, .coil-dim-active text { transition: all 0.3s ease; }
      .coil-vis-svg svg { transition: all 0.4s ease; }
      @keyframes coilPulse { 0%,100%{ opacity:1; } 50%{ opacity:0.6; } }
      .coil-dim-active { animation: coilPulse 2s ease-in-out infinite; }
    </style>`,s.querySelectorAll(`[data-dim]`).forEach(e=>{e.addEventListener(`mouseenter`,t=>{let n=e.dataset.dim,i={od:`Outside Diameter – The total outer diameter of the coil${r.od?`: `+r.od+` mm`:``}`,id:`Inside Diameter – The mandrel/core bore diameter${r.id?`: `+r.id+` mm`:``}`,width:`Strip Width – The width of the metal strip${r.width?`: `+r.width+` mm`:``}`,thickness:`Strip Thickness – Material gauge${r.thickness?`: `+r.thickness.toFixed(3)+` mm`:``}`};o.textContent=i[n]||``,o.style.display=`block`}),e.addEventListener(`mousemove`,e=>{let t=a.getBoundingClientRect(),n=e;o.style.left=n.clientX-t.left+12+`px`,o.style.top=n.clientY-t.top-30+`px`}),e.addEventListener(`mouseleave`,()=>{o.style.display=`none`})})}function l(e){r={...r,...e},c()}function u(e){i=e||`none`,c()}return c(),{update:l,setHighlight:u,getState:()=>r}}var r={valid:!0,message:``,hint:``,suggestions:[]};function i(e,t,n){return{valid:!1,message:e,hint:t,suggestions:n}}function a(e,t,n,a){if(!e||!t||!n||!a)return r;if(t<=0||e<=0||n<=0||a<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);let o=t*t-4*e*1e9/(Math.PI*n*a);if(o<=0)return i(`The entered values are physically impossible. For the specified weight and dimensions, the calculated inner diameter would be negative or zero.`,`The coil cannot physically exist with these inputs.`,[`Increase OD`,`Reduce Weight`,`Increase Width`]);let s=Math.sqrt(o);return s>=t?i(`Calculated ID would exceed the outer diameter — physically impossible.`,``,[`Increase Weight`,`Reduce OD`]):{valid:!0,message:``,hint:`Estimated ID ≈ ${s.toFixed(0)} mm`,suggestions:[]}}function o(e,t,n,a){if(!e||!t||!n||!a)return r;if(t<=0||e<=0||n<=0||a<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);let o=Math.sqrt(4*e*1e9/(Math.PI*n*a)+t*t);return!isFinite(o)||o<=0?i(`The entered values produce an invalid outer diameter.`,`The coil cannot physically exist with these inputs.`,[`Reduce Weight`,`Increase Width`]):o<=t?i(`Calculated OD would be less than or equal to ID — physically impossible.`,``,[`Increase Weight`,`Reduce ID`]):o>3e3?i(`Calculated OD exceeds 3000 mm — unrealistically large for a metal coil.`,`Typical coil OD ranges from 800–2200 mm.`,[`Reduce Weight`,`Increase Width`,`Increase ID`]):{valid:!0,message:``,hint:`Estimated OD ≈ ${o.toFixed(0)} mm`,suggestions:[]}}function s(e,t,n,a,o){if(!e||!t||!n||!a||!o)return r;if(e<=0||t<=0||n<=0||a<=0||o<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);if(n>=t)return i(`Inner diameter must be less than outer diameter.`,`ID cannot be equal to or greater than OD.`,[`Reduce ID`,`Increase OD`]);let s=e*4e9/(Math.PI*(t*t-n*n)*a*o);return!isFinite(s)||s<=0?i(`The entered values produce an invalid thickness.`,``,[`Verify Weight, OD, and ID values`]):s<.05?i(`Calculated thickness is ${s.toFixed(4)} mm — unrealistically thin for sheet metal.`,`Typical strip thickness ranges from 0.1 mm to 25 mm.`,[`Reduce Weight`,`Increase OD or reduce ID`]):s>30?i(`Calculated thickness is ${s.toFixed(1)} mm — unrealistically thick for a coiled strip.`,`Strip thicker than ~25 mm cannot be coiled.`,[`Increase Weight`,`Reduce OD or increase ID`,`Increase Width`]):{valid:!0,message:``,hint:`Estimated thickness ≈ ${s.toFixed(2)} mm`,suggestions:[]}}function c(e,t,n,a){if(!e||!t||!n||!a)return r;if(e<=0||t<=0||n<=0||a<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);if(n>=t)return i(`Inner diameter must be less than outer diameter.`,`ID cannot be equal to or greater than OD.`,[`Reduce ID`,`Increase OD`]);let o=e*4e9/(Math.PI*(t*t-n*n)*a);return!isFinite(o)||o<=0?i(`The entered values produce an invalid width.`,``,[`Verify Weight, OD, and ID values`]):o>3e3?i(`Calculated width is ${o.toFixed(0)} mm — exceeds maximum mill width.`,`Typical coil width ranges from 20–2500 mm.`,[`Reduce Weight`,`Increase OD`]):{valid:!0,message:``,hint:`Estimated width ≈ ${o.toFixed(0)} mm`,suggestions:[]}}function l(e,t,n,a){if(!e||!t||!n||!a)return r;if(e<=0||t<=0||n<=0||a<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);let o=e/(n/1e3*t/1e3*a);return!isFinite(o)||o<=0?i(`The entered values produce an invalid coil length.`,``,[`Verify Weight, Thickness, and Width`]):o>5e4?i(`Calculated length is ${(o/1e3).toFixed(1)} km — unusually long. Verify inputs.`,`Typical coil lengths range from 50–15,000 m.`,[`Reduce Weight`,`Increase Thickness or Width`]):o<1?i(`Calculated length is ${(o*1e3).toFixed(0)} mm — too short to form a coil.`,`A coil requires at least several meters of strip.`,[`Increase Weight`,`Reduce Thickness or Width`]):{valid:!0,message:``,hint:`Estimated length ≈ ${o.toFixed(0)} m`,suggestions:[]}}function u(e,t,n,a){if(!e||!t||!n||!a)return r;if(e<=0||t<=0||n<=0||a<=0)return i(`All values must be positive.`,``,[`Check your inputs`]);if(t>=e)return i(`Inner diameter must be less than outer diameter.`,`ID cannot be equal to or greater than OD.`,[`Reduce ID`,`Increase OD`]);let o=Math.PI*(e*e-t*t)*n*a/4e9;return!isFinite(o)||o<=0?i(`The entered values produce an invalid weight.`,``,[`Verify OD, ID, and Width values`]):o>5e4?i(`Calculated weight is ${(o/1e3).toFixed(1)} tons — unusually heavy.`,`Typical coils weigh 1–30 tons.`,[`Reduce OD`,`Increase ID`,`Reduce Width`]):{valid:!0,message:``,hint:`Estimated weight ≈ ${o.toFixed(0)} kg`,suggestions:[]}}function d(e){let{container:t,calcBtn:n}=e,r=document.createElement(`div`);r.id=`validationMsg`,r.className=`coil-validation-msg hidden`,t.appendChild(r);function i(e){if(!e.message&&!e.hint){r.classList.add(`hidden`),r.className=`coil-validation-msg hidden`,n.disabled=!1,n.classList.remove(`opacity-50`,`cursor-not-allowed`);return}if(r.classList.remove(`hidden`),e.valid)r.className=`coil-validation-msg coil-valid`,r.innerHTML=`<span class="coil-validation-icon">✓</span> ${e.hint}`,n.disabled=!1,n.classList.remove(`opacity-50`,`cursor-not-allowed`);else{r.className=`coil-validation-msg coil-invalid`;let t=`<span class="coil-validation-icon">⚠</span> <strong>${e.message}</strong>`;e.hint&&(t+=`<br><span class="coil-validation-hint">${e.hint}</span>`),e.suggestions.length&&(t+=`<ul class="coil-validation-suggestions">`,e.suggestions.forEach(e=>{t+=`<li>• ${e}</li>`}),t+=`</ul>`),r.innerHTML=t,n.disabled=!0,n.classList.add(`opacity-50`,`cursor-not-allowed`)}}function a(){r.classList.add(`hidden`),r.className=`coil-validation-msg hidden`,n.disabled=!1,n.classList.remove(`opacity-50`,`cursor-not-allowed`)}return{update:i,clear:a}}export{s as a,n as c,o as i,a as n,u as o,l as r,c as s,d as t};