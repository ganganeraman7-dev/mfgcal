import{c as te}from"./material-dropdown.aTjvk9ij.js";import{c as re,d as ae}from"./result-actions.B7Bp0VPj.js";const N=[{id:"mm",label:"mm (millimeter)",group:"Metric",factor:1},{id:"cm",label:"cm (centimeter)",group:"Metric",factor:10},{id:"m",label:"m (meter)",group:"Metric",factor:1e3},{id:"in",label:"in (inch)",group:"Imperial",factor:25.4},{id:"ft",label:"ft (foot)",group:"Imperial",factor:304.8}];let v="mm";function z(e){return e*N.find(t=>t.id===v).factor}function y(){return v}const W={basic:{label:"Basic Shapes",items:{round:{label:"Round",fields:[{id:"dia",label:"Diameter (mm)",placeholder:"100"}],perimeter:e=>Math.PI*e.dia,svg:e=>`<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="50" y1="50" x2="90" y2="50" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><text x="65" y="46" font-size="8" fill="currentColor">${e.dia||"D"}</text>`},square:{label:"Square",fields:[{id:"side",label:"Side Length (mm)",placeholder:"100"}],perimeter:e=>4*e.side,svg:e=>`<rect x="12" y="12" width="50" height="50" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="37" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.side||"?"}</text>`},rectangle:{label:"Rectangle",fields:[{id:"len",label:"Length (mm)",placeholder:"200"},{id:"wid",label:"Width (mm)",placeholder:"150"}],perimeter:e=>2*(e.len+e.wid),svg:e=>{const t=e.len&&e.wid?Math.max(.5,Math.min(2.5,e.len/e.wid)):1.4,r=70,a=48;let o,i;t>r/a?(o=r,i=r/t):(i=a,o=a*t);const s=(100-o)/2,l=(60-i)/2;return`<rect x="${s}" y="${l}" width="${o}" height="${i}" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="72" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`}},slot:{label:"Slot / Oblong",fields:[{id:"len",label:"Length (mm)",placeholder:"200"},{id:"wid",label:"Width (mm)",placeholder:"80"}],perimeter:e=>2*(e.len-e.wid)+Math.PI*e.wid,svg:e=>`<rect x="18" y="22" width="64" height="28" rx="14" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="64" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},hexagon:{label:"Hexagon",fields:[{id:"side",label:"Side Length (mm)",placeholder:"50"}],perimeter:e=>6*e.side,svg:()=>`<polygon points="${Array.from({length:6},(t,r)=>{const a=Math.PI/3*r-Math.PI/6;return`${50+35*Math.cos(a)},${50+35*Math.sin(a)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`},octagon:{label:"Octagon",fields:[{id:"side",label:"Side Length (mm)",placeholder:"40"}],perimeter:e=>8*e.side,svg:()=>`<polygon points="${Array.from({length:8},(t,r)=>{const a=Math.PI/4*r-Math.PI/8;return`${50+35*Math.cos(a)},${50+35*Math.sin(a)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`},polygon:{label:"Polygon (N Sides)",fields:[{id:"sides",label:"Number of Sides",placeholder:"5",min:3},{id:"side",label:"Side Length (mm)",placeholder:"40"}],perimeter:e=>e.sides*e.side,svg:e=>{const t=Math.max(3,e.sides||5);return`<polygon points="${Array.from({length:t},(a,o)=>{const i=2*Math.PI/t*o-Math.PI/2;return`${50+35*Math.cos(i)},${50+35*Math.sin(i)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`}}}},notch:{label:"Notch Shapes",items:{unotch:{label:"U Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"20"}],perimeter:e=>e.wid+2*e.dep,svg:e=>`<rect x="10" y="5" width="80" height="20" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,25 L30,60 L70,60 L70,25" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`},vnotch:{label:"V Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"25"}],perimeter:e=>2*Math.sqrt((e.wid/2)**2+e.dep**2),svg:e=>`<rect x="10" y="5" width="80" height="20" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,25 L50,65 L70,25" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="76" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`},cornernotch:{label:"Corner Notch",fields:[{id:"len",label:"Length (mm)",placeholder:"30"},{id:"wid",label:"Width (mm)",placeholder:"30"}],perimeter:e=>e.len+e.wid,svg:e=>`<rect x="15" y="5" width="65" height="55" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M15,5 L15,38 L48,38 L48,5" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},edgenotch:{label:"Edge Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"15"}],perimeter:e=>e.wid+2*e.dep,svg:e=>`<rect x="10" y="35" width="80" height="25" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,35 L30,15 L70,15 L70,35" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`}}},structural:{label:"Structural Shapes",items:{lshape:{label:"L Shape",fields:[{id:"ol",label:"Overall Length (mm)",placeholder:"100"},{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"lw",label:"Leg Width (mm)",placeholder:"20"}],perimeter:e=>2*(e.ol+e.ow)-2*e.lw,svg:e=>`<path d="M15,5 L15,60 L80,60 L80,47 L28,47 L28,5 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ol||"?"} × ${e.ow||"?"}</text>`},ushape:{label:"U Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"60"},{id:"lw",label:"Leg Width (mm)",placeholder:"15"}],perimeter:e=>2*e.oh+e.ow+2*(e.oh-e.lw)+(e.ow-2*e.lw),svg:e=>`<path d="M15,5 L15,60 L85,60 L85,5 L72,5 L72,48 L28,48 L28,5 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},cshape:{label:"C Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"60"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"fw",label:"Flange Width (mm)",placeholder:"15"}],perimeter:e=>2*e.oh+2*e.ow+2*(e.ow-e.fw)-2*e.fw,svg:e=>`<path d="M80,5 L20,5 L20,60 L80,60 L80,50 L32,50 L32,15 L80,15 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},tshape:{label:"T Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"sw",label:"Stem Width (mm)",placeholder:"20"}],perimeter:e=>2*e.ow+2*e.oh-e.sw,svg:e=>`<path d="M10,5 L90,5 L90,18 L60,18 L60,60 L40,60 L40,18 L10,18 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},cross:{label:"Cross Shape (+)",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"aw",label:"Arm Width (mm)",placeholder:"25"}],perimeter:e=>4*(e.ow+e.oh-2*e.aw),svg:e=>`<path d="M37,5 L63,5 L63,25 L85,25 L85,42 L63,42 L63,62 L37,62 L37,42 L15,42 L15,25 L37,25 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`}}},cutout:{label:"Cutout Shapes",items:{window:{label:"Window Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"150"},{id:"wid",label:"Width (mm)",placeholder:"100"}],perimeter:e=>2*(e.len+e.wid),svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="27" y="20" width="46" height="30" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},roundcutout:{label:"Round Cutout",fields:[{id:"dia",label:"Diameter (mm)",placeholder:"50"}],perimeter:e=>Math.PI*e.dia,svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><circle cx="50" cy="35" r="18" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">⌀${e.dia||"?"}</text>`},rectcutout:{label:"Rectangular Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"80"},{id:"wid",label:"Width (mm)",placeholder:"40"}],perimeter:e=>2*(e.len+e.wid),svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="25" y="22" width="50" height="26" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},slotcutout:{label:"Slot Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"60"},{id:"wid",label:"Width (mm)",placeholder:"20"}],perimeter:e=>2*(e.len-e.wid)+Math.PI*e.wid,svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="22" y="26" width="56" height="18" rx="9" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`}}},advanced:{label:"Advanced",items:{custom:{label:"Custom Perimeter",fields:[{id:"perim",label:"Total Perimeter (mm)",placeholder:"628"}],perimeter:e=>e.perim,svg:()=>'<path d="M20,60 C20,10 75,10 75,35 C75,60 35,50 45,20" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">Custom</text>'}}}},ie=["Blanking","Punching","Piercing","Notching","Trimming","Shearing","Parting","Slitting","Lancing","Shaving","Perforating","Nibbling"];function oe(e){const t={Blanking:`<rect x="10" y="40" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect id="opPunch" x="35" y="2" width="30" height="20" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="2;20;2" dur="1.5s" repeatCount="indefinite"/>
          </rect>
          <rect x="38" y="48" width="24" height="6" fill="var(--color-primary)" opacity="0.5" rx="1">
            <animate attributeName="opacity" values="0;0;0.7;0.7;0" dur="1.5s" repeatCount="indefinite"/>
            <animate attributeName="y" values="48;48;52;58;62" dur="1.5s" repeatCount="indefinite"/>
          </rect>`,Punching:`<rect x="10" y="40" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect x="40" y="2" width="20" height="22" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="2;18;2" dur="1.4s" repeatCount="indefinite"/>
          </rect>
          <circle cx="50" cy="44" r="6" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="1.5">
            <animate attributeName="opacity" values="0;0;1;1" dur="1.4s" repeatCount="indefinite"/>
          </circle>
          <circle cx="50" cy="56" r="4" fill="var(--color-text-muted)" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0.6;0" dur="1.4s" repeatCount="indefinite"/>
            <animate attributeName="cy" values="52;52;52;62;68" dur="1.4s" repeatCount="indefinite"/>
          </circle>`,Piercing:`<rect x="10" y="38" width="80" height="10" fill="var(--color-text-muted)" rx="1"/>
          <polygon points="50,5 44,25 56,25" fill="var(--color-primary)">
            <animate attributeName="points" values="50,5 44,25 56,25;50,20 44,40 56,40;50,5 44,25 56,25" dur="1.3s" repeatCount="indefinite"/>
          </polygon>`,Notching:`<polygon points="10,30 90,30 90,55 10,55" fill="var(--color-text-muted)"/>
          <rect x="10" y="10" width="30" height="20" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="10;28;10" dur="1.5s" repeatCount="indefinite"/>
          </rect>
          <polygon points="10,30 40,30 40,55 10,55" fill="var(--color-surface)" opacity="0">
            <animate attributeName="opacity" values="0;0;0.8;0.8" dur="1.5s" repeatCount="indefinite"/>
          </polygon>`,Trimming:`<rect x="15" y="35" width="70" height="10" fill="var(--color-text-muted)" rx="1"/>
          <rect x="60" y="10" width="25" height="25" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="10;28;10" dur="1.4s" repeatCount="indefinite"/>
          </rect>
          <rect x="62" y="38" width="20" height="5" fill="var(--color-text-muted)" opacity="0">
            <animate attributeName="opacity" values="0;0;0.6;0.6;0" dur="1.4s" repeatCount="indefinite"/>
            <animate attributeName="y" values="38;38;45;55;60" dur="1.4s" repeatCount="indefinite"/>
          </rect>`,Shearing:`<rect x="10" y="35" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect x="45" y="8" width="8" height="28" fill="var(--color-primary)" rx="1">
            <animate attributeName="y" values="8;27;8" dur="1.3s" repeatCount="indefinite"/>
          </rect>
          <rect x="52" y="36" width="36" height="7" fill="var(--color-text-muted)">
            <animate attributeName="x" values="52;58;52" dur="1.3s" repeatCount="indefinite"/>
            <animate attributeName="opacity" values="1;0.5;1" dur="1.3s" repeatCount="indefinite"/>
          </rect>`,Parting:`<rect x="10" y="35" width="35" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect x="55" y="35" width="35" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect x="43" y="10" width="14" height="25" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="10;28;10" dur="1.4s" repeatCount="indefinite"/>
          </rect>
          <rect x="10" y="35" width="35" height="8" fill="var(--color-text-muted)" rx="1">
            <animate attributeName="x" values="10;5;10" dur="1.4s" repeatCount="indefinite"/>
          </rect>
          <rect x="55" y="35" width="35" height="8" fill="var(--color-text-muted)" rx="1">
            <animate attributeName="x" values="55;60;55" dur="1.4s" repeatCount="indefinite"/>
          </rect>`,Slitting:`<rect x="10" y="35" width="80" height="6" fill="var(--color-text-muted)" rx="1"/>
          <circle cx="20" cy="35" r="10" fill="none" stroke="var(--color-primary)" stroke-width="2">
            <animate attributeName="cx" values="20;80;20" dur="2s" repeatCount="indefinite"/>
          </circle>
          <line x1="20" y1="41" x2="80" y2="41" stroke="var(--color-primary)" stroke-width="0.5" stroke-dasharray="2,2">
            <animate attributeName="stroke-dashoffset" values="0;-20" dur="1s" repeatCount="indefinite"/>
          </line>`,Lancing:`<rect x="10" y="32" width="80" height="10" fill="var(--color-text-muted)" rx="1"/>
          <rect x="35" y="8" width="30" height="18" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="8;24;8" dur="1.4s" repeatCount="indefinite"/>
          </rect>
          <path d="M40,35 L60,35" fill="none" stroke="var(--color-primary)" stroke-width="1.5" opacity="0">
            <animate attributeName="opacity" values="0;0;1;1;0" dur="1.4s" repeatCount="indefinite"/>
          </path>
          <path d="M40,37 L40,45 L60,37" fill="var(--color-text-muted)" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0.5;0" dur="1.4s" repeatCount="indefinite"/>
          </path>`,Shaving:`<rect x="10" y="35" width="80" height="10" fill="var(--color-text-muted)" rx="1"/>
          <rect x="30" y="12" width="40" height="16" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="12;22;12" dur="1.5s" repeatCount="indefinite"/>
          </rect>
          <rect x="32" y="35" width="36" height="1.5" fill="var(--color-primary)" opacity="0">
            <animate attributeName="opacity" values="0;0;0.8;0" dur="1.5s" repeatCount="indefinite"/>
          </rect>`,Perforating:`<rect x="10" y="35" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
          <g><circle cx="25" cy="39" r="3" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="1" opacity="0">
            <animate attributeName="opacity" values="0;0;1;1" dur="1.6s" repeatCount="indefinite"/>
          </circle><circle cx="42" cy="39" r="3" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="1" opacity="0">
            <animate attributeName="opacity" values="0;0;0;1;1" dur="1.6s" repeatCount="indefinite"/>
          </circle><circle cx="59" cy="39" r="3" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="1" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0;1" dur="1.6s" repeatCount="indefinite"/>
          </circle><circle cx="76" cy="39" r="3" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="1" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0;1" dur="1.6s" repeatCount="indefinite"/>
          </circle></g>
          <rect x="20" y="8" width="60" height="14" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="8;22;8" dur="1.6s" repeatCount="indefinite"/>
          </rect>`,Nibbling:`<rect x="10" y="35" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
          <rect x="20" y="10" width="12" height="16" fill="var(--color-primary)" rx="2">
            <animate attributeName="y" values="10;24;10;10;10;10" dur="2s" repeatCount="indefinite"/>
            <animate attributeName="x" values="20;20;20;40;60;20" dur="2s" repeatCount="indefinite"/>
          </rect>
          <circle cx="26" cy="39" r="3" fill="var(--color-surface)" opacity="0">
            <animate attributeName="opacity" values="0;0.8;0.8;0.8;0.8;0" dur="2s" repeatCount="indefinite"/>
          </circle>
          <circle cx="46" cy="39" r="3" fill="var(--color-surface)" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0.8;0.8;0" dur="2s" repeatCount="indefinite"/>
          </circle>`};return t[e]||t.Blanking}const F=[{start:0,end:45,color:"#00c853",label:"Light",duty:"Light Duty",range:"0–20 Ton"},{start:45,end:90,color:"#ff9800",label:"Medium",duty:"Medium Duty",range:"20–80 Ton"},{start:90,end:135,color:"#f44336",label:"Heavy",duty:"Heavy Duty",range:"80–200 Ton"},{start:135,end:180,color:"#9c27b0",label:"Very Heavy",duty:"Very Heavy Duty",range:"200+ Ton"}];function O(e){return e<=20?"Light Duty Range":e<=80?"Medium Duty Range":e<=200?"Heavy Duty Range":"Very Heavy Duty Range"}function le(e){let r;e<=0?r=0:e<=20?r=e/20*45:e<=80?r=45+(e-20)/60*45:e<=200?r=90+(e-80)/120*45:r=Math.min(135+(e-200)/200*45,180);const a=100,o=90,i=70;function s(n,d){const x=(n-180)*Math.PI/180,m=(d-180)*Math.PI/180;return`M ${a+i*Math.cos(x)} ${o+i*Math.sin(x)} A ${i} ${i} 0 0 1 ${a+i*Math.cos(m)} ${o+i*Math.sin(m)}`}let l=F.map((n,d)=>`<path d="${s(n.start,n.end)}" fill="none" stroke="${n.color}" stroke-width="10" stroke-linecap="round" opacity="0.3" class="gauge-zone" data-zone="${d}" style="cursor:pointer"/>`).join("");F.forEach(n=>{const d=((n.start+n.end)/2-180)*Math.PI/180,x=a+(i+14)*Math.cos(d),m=o+(i+14)*Math.sin(d);l+=`<text x="${x}" y="${m}" font-size="6" fill="${n.color}" text-anchor="middle" pointer-events="none">${n.label}</text>`});const c=(-180+r)*Math.PI/180,p=a+(i-10)*Math.cos(c),u=o+(i-10)*Math.sin(c);return l+=`<circle cx="${a}" cy="${o}" r="5" fill="var(--color-primary)"/>`,l+=`<line x1="${a}" y1="${o}" x2="${p}" y2="${u}" stroke="var(--color-primary)" stroke-width="3" stroke-linecap="round" class="gauge-needle" style="cursor:pointer" data-tonnage="${e.toFixed(2)}" data-zone="${O(e)}"/>`,l+=`<circle cx="${p}" cy="${u}" r="6" fill="transparent" class="gauge-needle" style="cursor:pointer" data-tonnage="${e.toFixed(2)}" data-zone="${O(e)}"/>`,l}function ne(e){let t=e.querySelector(".gauge-tooltip");t||(t=document.createElement("div"),t.className="gauge-tooltip",t.style.cssText="position:absolute;pointer-events:none;opacity:0;transition:opacity 0.2s;background:var(--color-surface-card);border:1px solid var(--color-border);border-radius:8px;padding:8px 12px;font-size:12px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.15);z-index:10;white-space:nowrap;",e.style.position="relative",e.appendChild(t));let r=null;function a(l,c,p){r&&(clearTimeout(r),r=null),t.innerHTML=l,t.style.opacity="1";const u=e.getBoundingClientRect();t.style.left=`${c-u.left}px`,t.style.top=`${p-u.top-50}px`,t.style.transform="translateX(-50%)"}function o(){t.style.opacity="0"}function i(){r=window.setTimeout(o,2500)}const s=e.querySelector("svg");s.querySelectorAll(".gauge-zone").forEach(l=>{const c=parseInt(l.getAttribute("data-zone")),p=F[c],u=`<strong style="color:${p.color}">${p.duty}</strong><br><span style="color:var(--color-text-muted)">${p.range}</span>`;l.addEventListener("mouseenter",n=>{a(u,n.clientX,n.clientY)}),l.addEventListener("mouseleave",o),l.addEventListener("touchstart",n=>{n.preventDefault();const d=n.touches[0];a(u,d.clientX,d.clientY),i()},{passive:!1})}),s.querySelectorAll(".gauge-needle").forEach(l=>{const c=l.getAttribute("data-tonnage"),p=l.getAttribute("data-zone");if(!c)return;const u=`<strong>Current Load</strong><br><span style="font-size:14px;font-weight:700;color:var(--color-primary)">${c} Ton</span><br><span style="color:var(--color-text-muted)">${p}</span>`;l.addEventListener("mouseenter",n=>{a(u,n.clientX,n.clientY)}),l.addEventListener("mouseleave",o),l.addEventListener("touchstart",n=>{n.preventDefault();const d=n.touches[0];a(u,d.clientX,d.clientY),i()},{passive:!1})})}const se=document.getElementById("app"),de=Object.entries(W).map(([e,t])=>`<optgroup label="${t.label}">${Object.entries(t.items).map(([r,a])=>`<option value="${r}">${a.label}</option>`).join("")}</optgroup>`).join("");se.innerHTML=`
      <div class="grid lg:grid-cols-[380px_1fr] gap-8">
        <div class="space-y-6">
          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Operation</h2>
            <select id="operation" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary">
              ${ie.map(e=>`<option value="${e}">${e}</option>`).join("")}
            </select>
            <!-- Operation Animation Panel -->
            <div class="mt-3 flex justify-center">
              <svg id="opAnimSvg" viewBox="0 0 100 70" class="w-full max-w-[200px] h-[90px]" aria-label="Operation animation"></svg>
            </div>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Material</h2>
            <div id="matDropdown"></div>
            <details class="mt-2">
              <summary class="text-sm text-text-muted cursor-pointer hover:text-text select-none">Material Properties</summary>
              <div class="mt-3 space-y-3">
                <div>
                  <span class="text-sm text-text-muted">Density (kg/m³)</span>
                  <input id="density" type="number" step="1" aria-label="Density (kg/m³)" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 7850" />
                </div>
                <div>
                  <span class="text-sm text-text-muted">Shear Strength (MPa)</span>
                  <input id="shearStrength" type="number" step="1" aria-label="Shear Strength (MPa)" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 340" />
                </div>
              </div>
            </details>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Unit</h2>
            <select id="unitSelect" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" aria-label="Measurement unit">
              <optgroup label="Metric">
                <option value="mm" selected>mm (millimeter)</option>
                <option value="cm">cm (centimeter)</option>
                <option value="m">m (meter)</option>
              </optgroup>
              <optgroup label="Imperial">
                <option value="in">in (inch)</option>
                <option value="ft">ft (foot)</option>
              </optgroup>
            </select>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Dimensions</h2>
            <label for="thickness" class="block"><span class="text-sm text-text-muted" id="thicknessLabel">Thickness (mm)</span>
              <input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 2.0" />
            </label>
            <label for="shapeType" class="block"><span class="text-sm text-text-muted">Shape Type</span>
              <select id="shapeType" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary">
                ${de}
              </select>
            </label>
            <div id="shapeFields" class="space-y-3"></div>
            <!-- Enhanced Live Shape Preview -->
            <div id="shapePreview" class="flex flex-col items-center gap-2 pt-2">
              <svg id="shapeSvg" viewBox="0 0 100 80" class="w-44 h-36 text-primary transition-all duration-200" overflow="visible"></svg>
            </div>
            <!-- Cutting Perimeter Card -->
            <div id="perimCard" class="bg-surface border border-primary/20 rounded-lg p-4 text-center">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Cutting Perimeter</p>
              <p class="text-2xl font-bold text-primary mt-1 transition-all" id="perimValue">— mm</p>
            </div>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Options</h2>
            <label for="qty" class="block"><span class="text-sm text-text-muted">Quantity of Cuts per Stroke</span>
              <span class="block text-xs text-text-muted/70 mt-0.5">Number of identical cuts performed in a single press stroke.</span>
              <input id="qty" type="number" value="1" min="1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
            </label>
            <details class="mt-4">
              <summary class="text-sm text-text-muted cursor-pointer hover:text-text select-none">Advanced Settings</summary>
              <div class="mt-3">
                <span class="text-sm text-text-muted">Safety Factor (%)</span>
                <input id="safety" type="number" value="25" min="0" step="1" aria-label="Safety Factor (%)" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
              </div>
            </details>
          </div>

          <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-medium py-3 rounded-lg transition-colors">Calculate Tonnage</button>
        </div>

        <!-- Results Panel -->
        <div id="results" class="hidden space-y-6"></div>
      </div>
    `;const ce=document.getElementById("opAnimSvg"),_=document.getElementById("operation");function S(){ce.innerHTML=oe(_.value)}_.addEventListener("change",S);S();const ue=document.getElementById("shapeFields"),L=document.getElementById("shapeType"),pe=document.getElementById("shapeSvg"),j=document.getElementById("perimValue");function g(){const e=L.value;for(const t of Object.values(W))if(e in t.items)return t.items[e];return null}function V(){const e=g();if(!e)return{};const t={};for(const r of e.fields)t[r.id]=parseFloat(document.getElementById(`sf_${r.id}`)?.value)||0;return t}let U=!1;function C(){const e=g();if(!e)return;const t=V();pe.innerHTML=e.svg(t);const r=e.perimeter(t);r>0?fe(j,r,y(),400):j.textContent=`— ${y()}`,U&&P()}function E(){const e=g();e&&(ue.innerHTML=e.fields.map(t=>{const r=t.label.replace(/\(mm\)/,`(${y()})`);return`<label for="sf_${t.id}" class="block"><span class="text-sm text-text-muted">${r}</span><input id="sf_${t.id}" type="number" step="0.1"${t.min?` min="${t.min}"`:""} class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="${t.placeholder}" /></label>`}).join(""),e.fields.forEach(t=>{document.getElementById(`sf_${t.id}`).addEventListener("input",C)}),C())}L.addEventListener("change",E);E();const M=document.getElementById("shearStrength"),Z=document.getElementById("density"),I=te({container:document.getElementById("matDropdown"),onSelect:(e,t,r)=>{r&&(M.value=String(r)),e&&(Z.value=String(e)),P()}});M.value=String(I.getShearStrength());Z.value=String(I.getDensity());U=!0;["thickness","qty","safety","shearStrength","density"].forEach(e=>{document.getElementById(e).addEventListener("input",P)});const H=document.getElementById("unitSelect"),me=document.getElementById("thicknessLabel");H.addEventListener("change",()=>{const e=N.find(s=>s.id===v).factor,t=H.value,r=N.find(s=>s.id===t).factor,a=e/r,o=document.getElementById("thickness");o.value&&(o.value=String(parseFloat((parseFloat(o.value)*a).toPrecision(6))));const i=g();i&&i.fields.forEach(s=>{if(s.label.includes("(mm)")||s.label.includes(`(${v})`)){const l=document.getElementById(`sf_${s.id}`);l&&l.value&&(l.value=String(parseFloat((parseFloat(l.value)*a).toPrecision(6))))}}),v=t,me.textContent=`Thickness (${y()})`,he(),C()});function he(){const e=g();e&&e.fields.forEach(t=>{const r=t.label.replace(/\(mm\)/,`(${y()})`),a=document.getElementById(`sf_${t.id}`);if(a){const o=a.previousElementSibling||a.parentElement?.querySelector("span");o&&(o.textContent=r)}})}function xe(){const e=g();return e?e.perimeter(V()):0}const k=new Map;function fe(e,t,r,a=600){const o=k.get(e);o&&cancelAnimationFrame(o);const i=performance.now(),s=l=>{const c=Math.min((l-i)/a,1),p=1-Math.pow(1-c,3);e.textContent=`${(t*p).toFixed(2)} ${r}`,c<1?k.set(e,requestAnimationFrame(s)):k.delete(e)};k.set(e,requestAnimationFrame(s))}function P(){document.getElementById("results").classList.contains("hidden")||G()}function G(){const e=parseFloat(document.getElementById("thickness").value)||0,t=z(e),r=parseFloat(M.value)||0,a=xe(),o=z(a),i=parseInt(document.getElementById("qty").value)||1,s=parseFloat(document.getElementById("safety").value)||0,l=document.getElementById("operation").value,c=I.getName(),u=g()?.label||L.value,n=y();if(t<=0||r<=0||o<=0){const f=document.getElementById("results");f.classList.remove("hidden"),f.innerHTML='<div class="bg-danger/10 border border-danger/30 rounded-xl p-5 text-danger text-sm">Please fill in all required fields with values greater than 0.</div>';return}const d=o*t*r*i,x=d/1e3,m=x/9.81,B=1+s/100,b=m*B,X={Blanking:"Minimum Tonnage Required for Blanking",Punching:"Minimum Tonnage Required to Punch Hole",Piercing:"Minimum Tonnage Required for Piercing",Notching:"Minimum Tonnage Required for Notching",Trimming:"Minimum Tonnage Required for Trimming",Shearing:"Minimum Tonnage Required for Shearing",Parting:"Minimum Tonnage Required for Parting",Slitting:"Minimum Tonnage Required for Slitting",Lancing:"Minimum Tonnage Required for Lancing",Shaving:"Minimum Tonnage Required for Shaving",Perforating:"Minimum Tonnage Required for Perforating",Nibbling:"Minimum Tonnage Required for Nibbling"}[l]||"Minimum Tonnage Required",w=[5,10,15,20,25,40,50,63,80,100,125,160,200,250,315,400,500,600,630,800,1e3,1250,1600,2e3,2500,3150,4e3,5e3,6300,8e3,1e4,12500,16e3,2e4,25e3,31500,4e4,5e4,63e3,8e4].find(f=>f>=b),$=w?`${w} Ton`:"Above 80,000 Ton – Custom Press Selection Required",T=document.getElementById("results");T.classList.remove("hidden"),T.innerHTML=`
        <div class="result-fade-in space-y-6">
          <!-- Press Capacity Cards -->
          <div class="grid sm:grid-cols-3 gap-4">
            <div class="bg-surface-card border-2 border-primary/40 rounded-xl p-6 text-center shadow-lg shadow-primary/5">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">${X}</p>
              <p class="text-4xl sm:text-5xl font-bold text-primary mt-2 result-updated"><span class="countup" data-target="${m.toFixed(2)}">0</span></p>
              <p class="text-sm text-text-muted mt-1">Ton</p>
              <p class="text-xs text-text-muted mt-2">Theoretical minimum tonnage required based on perimeter, material, thickness and cutting force.</p>
            </div>
            <div class="bg-surface-card border-2 border-success/40 rounded-xl p-6 text-center shadow-lg shadow-success/5">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Recommended Press Capacity</p>
              <p class="text-4xl sm:text-5xl font-bold text-success mt-2"><span class="countup" data-target="${b.toFixed(2)}">0</span></p>
              <p class="text-sm text-text-muted mt-1">Ton <span class="text-xs">(+${s}% safety)</span></p>
              <p class="text-xs text-text-muted mt-2">Recommended operating press capacity including safety margin.</p>
            </div>
            <div class="bg-surface-card border-2 border-warning/40 rounded-xl p-6 text-center shadow-lg shadow-warning/5">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Nearest Standard Press Size</p>
              ${w?`<p class="text-4xl sm:text-5xl font-bold text-warning mt-2"><span class="countup" data-target="${w}">0</span></p><p class="text-sm text-text-muted mt-1">Ton</p>`:'<p class="text-xl font-bold text-warning mt-2">Above 80,000 Ton – Custom Press Selection Required</p>'}
              <p class="text-xs text-text-muted mt-2">Next available standard commercial press capacity above recommended tonnage.</p>
            </div>
          </div>

          <!-- Tonnage Gauge -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3 text-center">Tonnage Gauge</h2>
            <div id="gaugeContainer" class="relative w-full max-w-[320px] mx-auto">
              <svg id="tonnageGauge" viewBox="0 0 200 110" class="w-full">${le(m)}</svg>
            </div>
          </div>

          <!-- Perimeter Visualization -->
          <div class="bg-surface-card border border-border rounded-xl p-6 text-center">
            <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Total Cutting Perimeter</p>
            <p class="text-3xl font-bold text-primary mt-2"><span class="countup" data-target="${a.toFixed(2)}">0</span> <span class="text-base font-normal">${n}</span></p>
          </div>

          <!-- Force Details -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Cutting Force</h2>
            <div class="grid sm:grid-cols-3 gap-4 text-center">
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Force (N)</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${d.toFixed(0)}" data-decimals="0">0</span></p>
              </div>
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Force (kN)</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${x.toFixed(2)}">0</span></p>
              </div>
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Tonnage</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${m.toFixed(2)}">0</span> T</p>
              </div>
            </div>
          </div>

          <!-- Summary Details -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Summary</h2>
            <div class="grid sm:grid-cols-2 gap-3 text-sm">
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Operation</span><span>${l}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Material</span><span>${c}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Shape</span><span>${u}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Thickness</span><span>${e} ${n}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Perimeter</span><span>${a.toFixed(2)} ${n}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Shear Strength</span><span>${r} MPa</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Safety Factor</span><span>${s}%</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Nearest Standard Press Size</span><span>${$}</span></div>
              ${i>1?`<div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Quantity</span><span>${i} cuts</span></div>`:""}
            </div>
          </div>

          <!-- Calculation Steps -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Calculation Steps</h2>
            <div class="space-y-3 text-sm font-mono bg-surface rounded-lg p-4 overflow-x-auto">
              <p><span class="text-text-muted">Step 1: Perimeter (${u})</span></p>
              <p class="pl-4">= <strong>${a.toFixed(2)} ${n}</strong>${n!=="mm"?` = ${o.toFixed(2)} mm`:""}</p>
              <p class="mt-2"><span class="text-text-muted">Step 2: Cutting Force (N)</span></p>
              <p class="pl-4">= Perimeter × Thickness × Shear Strength${i>1?" × Qty":""}</p>
              <p class="pl-4">= ${o.toFixed(2)} mm × ${t.toFixed(2)} mm × ${r} MPa${i>1?` × ${i}`:""}</p>
              <p class="pl-4">= <strong>${d.toFixed(0)} N</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 3: Force in kN</span></p>
              <p class="pl-4">= ${d.toFixed(0)} ÷ 1000 = <strong>${x.toFixed(2)} kN</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 4: Press Tonnage</span></p>
              <p class="pl-4">= ${x.toFixed(2)} ÷ 9.81 = <strong>${m.toFixed(2)} Ton</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 5: Apply Safety Factor (${s}%)</span></p>
              <p class="pl-4">= ${m.toFixed(2)} × ${B.toFixed(2)} = <strong>${b.toFixed(2)} Ton</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 6: Nearest Standard Press Selection</span></p>
              <p class="pl-4">Recommended Capacity = ${b.toFixed(2)} Ton</p>
              <p class="pl-4">Next Available Standard Press = <strong>${$}</strong></p>
            </div>
          </div>

          <div class="flex gap-3">
            <button id="copyBtn" class="flex-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span id="copyBtnText">Copy Results</span>
            </button>
            <button id="pdfBtn" class="flex-1 py-2.5 text-sm font-medium border border-border rounded-lg hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span id="pdfBtnText">Download PDF</span>
            </button>
          </div>
        </div>
      `,T.querySelectorAll(".countup").forEach(f=>{const R=parseFloat(f.dataset.target||"0"),Y=parseInt(f.dataset.decimals||"2");if(R>0){const Q=performance.now(),K=700,D=J=>{const A=Math.min((J-Q)/K,1),ee=1-Math.pow(1-A,3);f.textContent=(R*ee).toFixed(Y),A<1&&requestAnimationFrame(D)};requestAnimationFrame(D)}});const q=document.getElementById("gaugeContainer");q&&ne(q),document.getElementById("copyBtn").addEventListener("click",()=>{re({calculatorName:"Press Tonnage Calculator",calculatorSlug:"press-tonnage-calculator",inputs:[{label:"Operation",value:l},{label:"Material",value:c},{label:"Shape",value:u},{label:"Thickness",value:`${e} ${n}`},{label:"Perimeter",value:`${a.toFixed(2)} ${n}`},{label:"Shear Strength",value:`${r} MPa`},{label:"Safety Factor",value:`${s}%`}],results:[{label:"Cutting Force",value:`${d.toFixed(0)} N (${x.toFixed(2)} kN)`},{label:"Required Tonnage",value:`${m.toFixed(2)} Ton`},{label:"Recommended Capacity",value:`${b.toFixed(2)} Ton`},{label:"Nearest Standard Press",value:$}]})}),document.getElementById("pdfBtn").addEventListener("click",()=>{ae({calculatorName:"Press Tonnage Calculator",calculatorSlug:"press-tonnage-calculator",inputs:[{label:"Operation",value:l},{label:"Material",value:c},{label:"Shape",value:u},{label:"Thickness",value:`${e} ${n}`},{label:"Perimeter",value:`${a.toFixed(2)} ${n}`},{label:"Shear Strength",value:`${r} MPa`},{label:"Safety Factor",value:`${s}%`}],results:[{label:"Cutting Force",value:`${d.toFixed(0)} N (${x.toFixed(2)} kN)`},{label:"Required Tonnage",value:`${m.toFixed(2)} Ton`},{label:"Recommended Capacity",value:`${b.toFixed(2)} Ton`},{label:"Nearest Standard Press",value:$}],formula:"Tonnage = (Perimeter × Thickness × Shear Strength) ÷ 9810"})})}document.getElementById("calcBtn").addEventListener("click",()=>{G();const e=document.getElementById("results");e.classList.contains("hidden")||e.scrollIntoView({behavior:"smooth",block:"start"})});document.getElementById("operation").addEventListener("change",()=>{S(),P()});const h=new URLSearchParams(window.location.search);h.has("t")&&(h.get("op")&&(document.getElementById("operation").value=h.get("op"),S()),h.get("ss")&&(M.value=h.get("ss")),document.getElementById("thickness").value=h.get("t")||"",h.get("shape")&&(L.value=h.get("shape"),E()),h.get("sf")&&(document.getElementById("safety").value=h.get("sf")),h.get("qty")&&(document.getElementById("qty").value=h.get("qty")),setTimeout(()=>{const e=g();e&&e.fields.forEach(t=>{const r=h.get(t.id);r&&(document.getElementById(`sf_${t.id}`).value=r)}),C()},100));document.getElementById("tableSearch").addEventListener("input",e=>{const t=e.target.value.toLowerCase();document.querySelectorAll(".mat-row").forEach(r=>{r.style.display=r.textContent.toLowerCase().includes(t)?"":"none"})});
