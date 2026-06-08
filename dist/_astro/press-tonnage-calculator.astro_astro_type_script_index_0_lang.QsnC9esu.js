import{c as X}from"./material-dropdown.aTjvk9ij.js";const H={basic:{label:"Basic Shapes",items:{round:{label:"Round",fields:[{id:"dia",label:"Diameter (mm)",placeholder:"100"}],perimeter:e=>Math.PI*e.dia,svg:e=>`<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="50" y1="50" x2="90" y2="50" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><text x="65" y="46" font-size="8" fill="currentColor">${e.dia||"D"}</text>`},square:{label:"Square",fields:[{id:"side",label:"Side Length (mm)",placeholder:"100"}],perimeter:e=>4*e.side,svg:e=>`<rect x="12" y="12" width="50" height="50" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="37" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.side||"?"}</text>`},rectangle:{label:"Rectangle",fields:[{id:"len",label:"Length (mm)",placeholder:"200"},{id:"wid",label:"Width (mm)",placeholder:"150"}],perimeter:e=>2*(e.len+e.wid),svg:e=>{const t=e.len&&e.wid?Math.max(.5,Math.min(2.5,e.len/e.wid)):1.4,r=70,a=48;let i,o;t>r/a?(i=r,o=r/t):(o=a,i=a*t);const c=(100-i)/2,n=(60-o)/2;return`<rect x="${c}" y="${n}" width="${i}" height="${o}" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="72" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`}},slot:{label:"Slot / Oblong",fields:[{id:"len",label:"Length (mm)",placeholder:"200"},{id:"wid",label:"Width (mm)",placeholder:"80"}],perimeter:e=>2*(e.len-e.wid)+Math.PI*e.wid,svg:e=>`<rect x="18" y="22" width="64" height="28" rx="14" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="64" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},hexagon:{label:"Hexagon",fields:[{id:"side",label:"Side Length (mm)",placeholder:"50"}],perimeter:e=>6*e.side,svg:()=>`<polygon points="${Array.from({length:6},(t,r)=>{const a=Math.PI/3*r-Math.PI/6;return`${50+35*Math.cos(a)},${50+35*Math.sin(a)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`},octagon:{label:"Octagon",fields:[{id:"side",label:"Side Length (mm)",placeholder:"40"}],perimeter:e=>8*e.side,svg:()=>`<polygon points="${Array.from({length:8},(t,r)=>{const a=Math.PI/4*r-Math.PI/8;return`${50+35*Math.cos(a)},${50+35*Math.sin(a)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`},polygon:{label:"Polygon (N Sides)",fields:[{id:"sides",label:"Number of Sides",placeholder:"5",min:3},{id:"side",label:"Side Length (mm)",placeholder:"40"}],perimeter:e=>e.sides*e.side,svg:e=>{const t=Math.max(3,e.sides||5);return`<polygon points="${Array.from({length:t},(a,i)=>{const o=2*Math.PI/t*i-Math.PI/2;return`${50+35*Math.cos(o)},${50+35*Math.sin(o)}`}).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5"/>`}}}},notch:{label:"Notch Shapes",items:{unotch:{label:"U Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"20"}],perimeter:e=>e.wid+2*e.dep,svg:e=>`<rect x="10" y="5" width="80" height="20" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,25 L30,60 L70,60 L70,25" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`},vnotch:{label:"V Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"25"}],perimeter:e=>2*Math.sqrt((e.wid/2)**2+e.dep**2),svg:e=>`<rect x="10" y="5" width="80" height="20" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,25 L50,65 L70,25" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="76" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`},cornernotch:{label:"Corner Notch",fields:[{id:"len",label:"Length (mm)",placeholder:"30"},{id:"wid",label:"Width (mm)",placeholder:"30"}],perimeter:e=>e.len+e.wid,svg:e=>`<rect x="15" y="5" width="65" height="55" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M15,5 L15,38 L48,38 L48,5" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},edgenotch:{label:"Edge Notch",fields:[{id:"wid",label:"Width (mm)",placeholder:"30"},{id:"dep",label:"Depth (mm)",placeholder:"15"}],perimeter:e=>e.wid+2*e.dep,svg:e=>`<rect x="10" y="35" width="80" height="25" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><path d="M30,35 L30,15 L70,15 L70,35" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.wid||"?"} × ${e.dep||"?"}</text>`}}},structural:{label:"Structural Shapes",items:{lshape:{label:"L Shape",fields:[{id:"ol",label:"Overall Length (mm)",placeholder:"100"},{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"lw",label:"Leg Width (mm)",placeholder:"20"}],perimeter:e=>2*(e.ol+e.ow)-2*e.lw,svg:e=>`<path d="M15,5 L15,60 L80,60 L80,47 L28,47 L28,5 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ol||"?"} × ${e.ow||"?"}</text>`},ushape:{label:"U Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"60"},{id:"lw",label:"Leg Width (mm)",placeholder:"15"}],perimeter:e=>2*e.oh+e.ow+2*(e.oh-e.lw)+(e.ow-2*e.lw),svg:e=>`<path d="M15,5 L15,60 L85,60 L85,5 L72,5 L72,48 L28,48 L28,5 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},cshape:{label:"C Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"60"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"fw",label:"Flange Width (mm)",placeholder:"15"}],perimeter:e=>2*e.oh+2*e.ow+2*(e.ow-e.fw)-2*e.fw,svg:e=>`<path d="M80,5 L20,5 L20,60 L80,60 L80,50 L32,50 L32,15 L80,15 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},tshape:{label:"T Shape",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"sw",label:"Stem Width (mm)",placeholder:"20"}],perimeter:e=>2*e.ow+2*e.oh-e.sw,svg:e=>`<path d="M10,5 L90,5 L90,18 L60,18 L60,60 L40,60 L40,18 L10,18 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`},cross:{label:"Cross Shape (+)",fields:[{id:"ow",label:"Overall Width (mm)",placeholder:"80"},{id:"oh",label:"Overall Height (mm)",placeholder:"80"},{id:"aw",label:"Arm Width (mm)",placeholder:"25"}],perimeter:e=>4*(e.ow+e.oh-2*e.aw),svg:e=>`<path d="M37,5 L63,5 L63,25 L85,25 L85,42 L63,42 L63,62 L37,62 L37,42 L15,42 L15,25 L37,25 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.ow||"?"} × ${e.oh||"?"}</text>`}}},cutout:{label:"Cutout Shapes",items:{window:{label:"Window Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"150"},{id:"wid",label:"Width (mm)",placeholder:"100"}],perimeter:e=>2*(e.len+e.wid),svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="27" y="20" width="46" height="30" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},roundcutout:{label:"Round Cutout",fields:[{id:"dia",label:"Diameter (mm)",placeholder:"50"}],perimeter:e=>Math.PI*e.dia,svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><circle cx="50" cy="35" r="18" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">⌀${e.dia||"?"}</text>`},rectcutout:{label:"Rectangular Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"80"},{id:"wid",label:"Width (mm)",placeholder:"40"}],perimeter:e=>2*(e.len+e.wid),svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="25" y="22" width="50" height="26" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`},slotcutout:{label:"Slot Cutout",fields:[{id:"len",label:"Length (mm)",placeholder:"60"},{id:"wid",label:"Width (mm)",placeholder:"20"}],perimeter:e=>2*(e.len-e.wid)+Math.PI*e.wid,svg:e=>`<rect x="15" y="10" width="70" height="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3,2"/><rect x="22" y="26" width="56" height="18" rx="9" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">${e.len||"?"} × ${e.wid||"?"}</text>`}}},advanced:{label:"Advanced",items:{custom:{label:"Custom Perimeter",fields:[{id:"perim",label:"Total Perimeter (mm)",placeholder:"628"}],perimeter:e=>e.perim,svg:()=>'<path d="M20,60 C20,10 75,10 75,35 C75,60 35,50 45,20" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="50" y="74" font-size="7" fill="currentColor" text-anchor="middle">Custom</text>'}}}},Y=["Blanking","Punching","Piercing","Notching","Trimming","Shearing","Parting","Slitting","Lancing","Shaving","Perforating","Nibbling"];function Q(e){const t={Blanking:`<rect x="10" y="40" width="80" height="8" fill="var(--color-text-muted)" rx="1"/>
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
          </circle>`};return t[e]||t.Blanking}const E=[{start:0,end:45,color:"#00c853",label:"Light",duty:"Light Duty",range:"0–20 Ton"},{start:45,end:90,color:"#ff9800",label:"Medium",duty:"Medium Duty",range:"20–80 Ton"},{start:90,end:135,color:"#f44336",label:"Heavy",duty:"Heavy Duty",range:"80–200 Ton"},{start:135,end:180,color:"#9c27b0",label:"Very Heavy",duty:"Very Heavy Duty",range:"200+ Ton"}];function z(e){return e<=20?"Light Duty Range":e<=80?"Medium Duty Range":e<=200?"Heavy Duty Range":"Very Heavy Duty Range"}function K(e){let r;e<=0?r=0:e<=20?r=e/20*45:e<=80?r=45+(e-20)/60*45:e<=200?r=90+(e-80)/120*45:r=Math.min(135+(e-200)/200*45,180);const a=100,i=90,o=70;function c(s,p){const x=(s-180)*Math.PI/180,y=(p-180)*Math.PI/180;return`M ${a+o*Math.cos(x)} ${i+o*Math.sin(x)} A ${o} ${o} 0 0 1 ${a+o*Math.cos(y)} ${i+o*Math.sin(y)}`}let n=E.map((s,p)=>`<path d="${c(s.start,s.end)}" fill="none" stroke="${s.color}" stroke-width="10" stroke-linecap="round" opacity="0.3" class="gauge-zone" data-zone="${p}" style="cursor:pointer"/>`).join("");E.forEach(s=>{const p=((s.start+s.end)/2-180)*Math.PI/180,x=a+(o+14)*Math.cos(p),y=i+(o+14)*Math.sin(p);n+=`<text x="${x}" y="${y}" font-size="6" fill="${s.color}" text-anchor="middle" pointer-events="none">${s.label}</text>`});const u=(-180+r)*Math.PI/180,l=a+(o-10)*Math.cos(u),d=i+(o-10)*Math.sin(u);return n+=`<circle cx="${a}" cy="${i}" r="5" fill="var(--color-primary)"/>`,n+=`<line x1="${a}" y1="${i}" x2="${l}" y2="${d}" stroke="var(--color-primary)" stroke-width="3" stroke-linecap="round" class="gauge-needle" style="cursor:pointer" data-tonnage="${e.toFixed(2)}" data-zone="${z(e)}"/>`,n+=`<circle cx="${l}" cy="${d}" r="6" fill="transparent" class="gauge-needle" style="cursor:pointer" data-tonnage="${e.toFixed(2)}" data-zone="${z(e)}"/>`,n}function J(e){let t=e.querySelector(".gauge-tooltip");t||(t=document.createElement("div"),t.className="gauge-tooltip",t.style.cssText="position:absolute;pointer-events:none;opacity:0;transition:opacity 0.2s;background:var(--color-surface-card);border:1px solid var(--color-border);border-radius:8px;padding:8px 12px;font-size:12px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.15);z-index:10;white-space:nowrap;",e.style.position="relative",e.appendChild(t));let r=null;function a(n,u,l){r&&(clearTimeout(r),r=null),t.innerHTML=n,t.style.opacity="1";const d=e.getBoundingClientRect();t.style.left=`${u-d.left}px`,t.style.top=`${l-d.top-50}px`,t.style.transform="translateX(-50%)"}function i(){t.style.opacity="0"}function o(){r=window.setTimeout(i,2500)}const c=e.querySelector("svg");c.querySelectorAll(".gauge-zone").forEach(n=>{const u=parseInt(n.getAttribute("data-zone")),l=E[u],d=`<strong style="color:${l.color}">${l.duty}</strong><br><span style="color:var(--color-text-muted)">${l.range}</span>`;n.addEventListener("mouseenter",s=>{a(d,s.clientX,s.clientY)}),n.addEventListener("mouseleave",i),n.addEventListener("touchstart",s=>{s.preventDefault();const p=s.touches[0];a(d,p.clientX,p.clientY),o()},{passive:!1})}),c.querySelectorAll(".gauge-needle").forEach(n=>{const u=n.getAttribute("data-tonnage"),l=n.getAttribute("data-zone");if(!u)return;const d=`<strong>Current Load</strong><br><span style="font-size:14px;font-weight:700;color:var(--color-primary)">${u} Ton</span><br><span style="color:var(--color-text-muted)">${l}</span>`;n.addEventListener("mouseenter",s=>{a(d,s.clientX,s.clientY)}),n.addEventListener("mouseleave",i),n.addEventListener("touchstart",s=>{s.preventDefault();const p=s.touches[0];a(d,p.clientX,p.clientY),o()},{passive:!1})})}const ee=document.getElementById("app"),te=Object.entries(H).map(([e,t])=>`<optgroup label="${t.label}">${Object.entries(t.items).map(([r,a])=>`<option value="${r}">${a.label}</option>`).join("")}</optgroup>`).join("");ee.innerHTML=`
      <div class="grid lg:grid-cols-[380px_1fr] gap-8">
        <div class="space-y-6">
          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Operation</h2>
            <select id="operation" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary">
              ${Y.map(e=>`<option value="${e}">${e}</option>`).join("")}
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
                <label class="block"><span class="text-sm text-text-muted">Density (kg/m³)</span>
                  <input id="density" type="number" step="1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 7850" />
                </label>
                <label class="block"><span class="text-sm text-text-muted">Shear Strength (MPa)</span>
                  <input id="shearStrength" type="number" step="1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 340" />
                </label>
              </div>
            </details>
          </div>

          <div class="bg-surface-card border border-border rounded-xl p-6 space-y-5">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider">Dimensions</h2>
            <label class="block"><span class="text-sm text-text-muted">Thickness (mm)</span>
              <input id="thickness" type="number" step="0.01" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="e.g. 2.0" />
            </label>
            <label class="block"><span class="text-sm text-text-muted">Shape Type</span>
              <select id="shapeType" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary">
                ${te}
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
            <label class="block"><span class="text-sm text-text-muted">Quantity of Cuts per Stroke</span>
              <span class="block text-xs text-text-muted/70 mt-0.5">Number of identical cuts performed in a single press stroke.</span>
              <input id="qty" type="number" value="1" min="1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
            </label>
            <details class="mt-4">
              <summary class="text-sm text-text-muted cursor-pointer hover:text-text select-none">Advanced Settings</summary>
              <label class="block mt-3"><span class="text-sm text-text-muted">Safety Factor (%)</span>
                <input id="safety" type="number" value="25" min="0" step="1" class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" />
              </label>
            </details>
          </div>

          <!-- Calculate Button with Press Ram Animation -->
          <div class="relative">
            <div id="pressRamWrap" class="overflow-hidden rounded-lg" style="height:0;transition:height 0.3s ease">
              <svg id="pressRamSvg" viewBox="0 0 200 60" class="w-full h-[60px]">
                <rect x="0" y="40" width="200" height="20" fill="var(--color-text-muted)" opacity="0.3" rx="2"/>
                <rect id="ramRect" x="60" y="0" width="80" height="20" fill="var(--color-primary)" rx="3" opacity="0.9"/>
                <rect x="85" y="38" width="30" height="6" fill="var(--color-text-muted)" opacity="0.2" rx="1"/>
              </svg>
            </div>
            <button id="calcBtn" class="w-full bg-primary hover:bg-primary-hover text-white font-medium py-3 rounded-lg transition-colors relative z-10">Calculate Tonnage</button>
          </div>
        </div>

        <!-- Results Panel -->
        <div id="results" class="hidden space-y-6"></div>
      </div>
    `;const re=document.getElementById("opAnimSvg"),O=document.getElementById("operation");function S(){re.innerHTML=Q(O.value)}O.addEventListener("change",S);S();const ae=document.getElementById("shapeFields"),b=document.getElementById("shapeType"),ie=document.getElementById("shapeSvg"),D=document.getElementById("perimValue");function f(){const e=b.value;for(const t of Object.values(H))if(e in t.items)return t.items[e];return null}function F(){const e=f();if(!e)return{};const t={};for(const r of e.fields)t[r.id]=parseFloat(document.getElementById(`sf_${r.id}`)?.value)||0;return t}let W=!1;function B(){const e=f();if(!e)return;const t=F();ie.innerHTML=e.svg(t);const r=e.perimeter(t);r>0?oe(D,r,"mm",400):D.textContent="— mm",W&&L()}function I(){const e=f();e&&(ae.innerHTML=e.fields.map(t=>`<label class="block"><span class="text-sm text-text-muted">${t.label}</span><input id="sf_${t.id}" type="number" step="0.1"${t.min?` min="${t.min}"`:""} class="mt-1 w-full bg-surface border border-border rounded-lg px-3 py-2 text-text focus:outline-none focus:border-primary" placeholder="${t.placeholder}" /></label>`).join(""),e.fields.forEach(t=>{document.getElementById(`sf_${t.id}`).addEventListener("input",B)}),B())}b.addEventListener("change",I);I();const v=document.getElementById("shearStrength"),j=document.getElementById("density"),q=X({container:document.getElementById("matDropdown"),onSelect:(e,t,r)=>{r&&(v.value=String(r)),e&&(j.value=String(e)),L()}});v.value=String(q.getShearStrength());j.value=String(q.getDensity());W=!0;["thickness","qty","safety","shearStrength","density"].forEach(e=>{document.getElementById(e).addEventListener("input",L)});function V(){const e=f();return e?e.perimeter(F()):0}const C=new Map;function oe(e,t,r,a=600){const i=C.get(e);i&&cancelAnimationFrame(i);const o=performance.now(),c=n=>{const u=Math.min((n-o)/a,1),l=1-Math.pow(1-u,3);e.textContent=`${(t*l).toFixed(2)} ${r}`,u<1?C.set(e,requestAnimationFrame(c)):C.delete(e)};C.set(e,requestAnimationFrame(c))}function L(){const e=parseFloat(document.getElementById("thickness").value)||0,t=parseFloat(v.value)||0,r=V();parseInt(document.getElementById("qty").value),parseFloat(document.getElementById("safety").value),!(e<=0||t<=0||r<=0)&&U()}function U(){const e=parseFloat(document.getElementById("thickness").value)||0,t=parseFloat(v.value)||0,r=V(),a=parseInt(document.getElementById("qty").value)||1,i=parseFloat(document.getElementById("safety").value)||0,o=document.getElementById("operation").value,c=q.getName(),u=f()?.label||b.value;if(e<=0||t<=0||r<=0){const m=document.getElementById("results");m.classList.remove("hidden"),m.innerHTML='<div class="bg-danger/10 border border-danger/30 rounded-xl p-5 text-danger text-sm">Please fill in all required fields with values greater than 0.</div>';return}const l=r*e*t*a,d=l/1e3,s=d/9.81,p=1+i/100,x=s*p,_={Blanking:"Minimum Tonnage Required for Blanking",Punching:"Minimum Tonnage Required to Punch Hole",Piercing:"Minimum Tonnage Required for Piercing",Notching:"Minimum Tonnage Required for Notching",Trimming:"Minimum Tonnage Required for Trimming",Shearing:"Minimum Tonnage Required for Shearing",Parting:"Minimum Tonnage Required for Parting",Slitting:"Minimum Tonnage Required for Slitting",Lancing:"Minimum Tonnage Required for Lancing",Shaving:"Minimum Tonnage Required for Shaving",Perforating:"Minimum Tonnage Required for Perforating",Nibbling:"Minimum Tonnage Required for Nibbling"}[o]||"Minimum Tonnage Required",w=[5,10,15,20,25,40,50,63,80,100,125,160,200,250,315,400,500,600,630,800,1e3,1250,1600,2e3,2500,3150,4e3,5e3,6300,8e3,1e4,12500,16e3,2e4,25e3,31500,4e4,5e4,63e3,8e4].find(m=>m>=x),M=w?`${w} Ton`:"Above 80,000 Ton – Custom Press Selection Required",T=document.getElementById("results");T.classList.remove("hidden"),T.innerHTML=`
        <div class="result-fade-in space-y-6">
          <!-- Press Capacity Cards -->
          <div class="grid sm:grid-cols-3 gap-4">
            <div class="bg-surface-card border-2 border-primary/40 rounded-xl p-6 text-center shadow-lg shadow-primary/5">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">${_}</p>
              <p class="text-4xl sm:text-5xl font-bold text-primary mt-2 result-updated"><span class="countup" data-target="${s.toFixed(2)}">0</span></p>
              <p class="text-sm text-text-muted mt-1">Ton</p>
              <p class="text-xs text-text-muted mt-2">Theoretical minimum tonnage required based on perimeter, material, thickness and cutting force.</p>
            </div>
            <div class="bg-surface-card border-2 border-success/40 rounded-xl p-6 text-center shadow-lg shadow-success/5">
              <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Recommended Press Capacity</p>
              <p class="text-4xl sm:text-5xl font-bold text-success mt-2"><span class="countup" data-target="${x.toFixed(2)}">0</span></p>
              <p class="text-sm text-text-muted mt-1">Ton <span class="text-xs">(+${i}% safety)</span></p>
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
              <svg id="tonnageGauge" viewBox="0 0 200 110" class="w-full">${K(s)}</svg>
            </div>
          </div>

          <!-- Perimeter Visualization -->
          <div class="bg-surface-card border border-border rounded-xl p-6 text-center">
            <p class="text-xs text-text-muted uppercase tracking-wider font-semibold">Total Cutting Perimeter</p>
            <p class="text-3xl font-bold text-primary mt-2"><span class="countup" data-target="${r.toFixed(2)}">0</span> <span class="text-base font-normal">mm</span></p>
          </div>

          <!-- Force Details -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Cutting Force</h2>
            <div class="grid sm:grid-cols-3 gap-4 text-center">
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Force (N)</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${l.toFixed(0)}" data-decimals="0">0</span></p>
              </div>
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Force (kN)</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${d.toFixed(2)}">0</span></p>
              </div>
              <div class="bg-surface rounded-lg p-3">
                <p class="text-xs text-text-muted">Tonnage</p>
                <p class="text-lg font-bold mt-1"><span class="countup" data-target="${s.toFixed(2)}">0</span> T</p>
              </div>
            </div>
          </div>

          <!-- Summary Details -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Summary</h2>
            <div class="grid sm:grid-cols-2 gap-3 text-sm">
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Operation</span><span>${o}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Material</span><span>${c}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Shape</span><span>${u}</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Thickness</span><span>${e} mm</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Perimeter</span><span>${r.toFixed(2)} mm</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Shear Strength</span><span>${t} MPa</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Safety Factor</span><span>${i}%</span></div>
              <div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Nearest Standard Press Size</span><span>${M}</span></div>
              ${a>1?`<div class="flex justify-between py-2 border-b border-border"><span class="text-text-muted">Quantity</span><span>${a} cuts</span></div>`:""}
            </div>
          </div>

          <!-- Calculation Steps -->
          <div class="bg-surface-card border border-border rounded-xl p-6">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-4">Calculation Steps</h2>
            <div class="space-y-3 text-sm font-mono bg-surface rounded-lg p-4 overflow-x-auto">
              <p><span class="text-text-muted">Step 1: Perimeter (${u})</span></p>
              <p class="pl-4">= <strong>${r.toFixed(2)} mm</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 2: Cutting Force (N)</span></p>
              <p class="pl-4">= Perimeter × Thickness × Shear Strength${a>1?" × Qty":""}</p>
              <p class="pl-4">= ${r.toFixed(2)} × ${e} × ${t}${a>1?` × ${a}`:""}</p>
              <p class="pl-4">= <strong>${l.toFixed(0)} N</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 3: Force in kN</span></p>
              <p class="pl-4">= ${l.toFixed(0)} ÷ 1000 = <strong>${d.toFixed(2)} kN</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 4: Press Tonnage</span></p>
              <p class="pl-4">= ${d.toFixed(2)} ÷ 9.81 = <strong>${s.toFixed(2)} Ton</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 5: Apply Safety Factor (${i}%)</span></p>
              <p class="pl-4">= ${s.toFixed(2)} × ${p.toFixed(2)} = <strong>${x.toFixed(2)} Ton</strong></p>
              <p class="mt-2"><span class="text-text-muted">Step 6: Nearest Standard Press Selection</span></p>
              <p class="pl-4">Recommended Capacity = ${x.toFixed(2)} Ton</p>
              <p class="pl-4">Next Available Standard Press = <strong>${M}</strong></p>
            </div>
          </div>

          <div class="flex flex-wrap gap-3">
            <button id="copyBtn" class="flex items-center gap-2 px-4 py-2 bg-surface-card border border-border rounded-lg text-sm hover:border-primary transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
              Copy Results
            </button>
            <button id="shareBtn" class="flex items-center gap-2 px-4 py-2 bg-surface-card border border-border rounded-lg text-sm hover:border-primary transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
              Share URL
            </button>
          </div>
        </div>
      `,T.querySelectorAll(".countup").forEach(m=>{const g=parseFloat(m.dataset.target||"0"),P=parseInt(m.dataset.decimals||"2");if(g>0){const $=performance.now(),N=700,k=Z=>{const A=Math.min((Z-$)/N,1),G=1-Math.pow(1-A,3);m.textContent=(g*G).toFixed(P),A<1&&requestAnimationFrame(k)};requestAnimationFrame(k)}});const R=document.getElementById("gaugeContainer");R&&J(R),document.getElementById("copyBtn").addEventListener("click",()=>{const m=`Press Tonnage Calculation
━━━━━━━━━━━━━━━━━━
Operation: ${o}
Material: ${c}
Shape: ${u}
Thickness: ${e} mm
Perimeter: ${r.toFixed(2)} mm
Shear Strength: ${t} MPa

Cutting Force: ${l.toFixed(0)} N (${d.toFixed(2)} kN)
Required Press Tonnage: ${s.toFixed(2)} Ton
Recommended Capacity: ${x.toFixed(2)} Ton (${i}% safety)
Nearest Standard Press Size: ${M}

Calculated at mfgcal.com/press-tonnage-calculator`;navigator.clipboard.writeText(m);const g=document.getElementById("copyBtn");g.textContent="✓ Copied",setTimeout(()=>{g.innerHTML='<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>Copy Results'},2e3)}),document.getElementById("shareBtn").addEventListener("click",()=>{const m=new URLSearchParams({op:o,mat:c,ss:String(t),t:String(e),shape:b.value,sf:String(i),qty:String(a)}),g=F();Object.entries(g).forEach(([N,k])=>m.set(N,String(k)));const P=`${window.location.origin}${window.location.pathname}?${m.toString()}`;navigator.clipboard.writeText(P);const $=document.getElementById("shareBtn");$.textContent="✓ URL Copied",setTimeout(()=>{$.innerHTML='<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>Share URL'},2e3)})}function se(){return new Promise(e=>{const t=document.getElementById("pressRamWrap"),r=document.getElementById("ramRect");t.style.height="60px",r.setAttribute("y","0");let a=performance.now();const i=o=>{const c=Math.min((o-a)/400,1),n=c<.5?2*c*c:1-Math.pow(-2*c+2,2)/2;r.setAttribute("y",String(n*22)),c<1?requestAnimationFrame(i):setTimeout(()=>{a=performance.now();const u=l=>{const d=Math.min((l-a)/300,1);r.setAttribute("y",String((1-d)*22)),d<1?requestAnimationFrame(u):setTimeout(()=>{t.style.height="0",e()},150)};requestAnimationFrame(u)},150)};requestAnimationFrame(i)})}document.getElementById("calcBtn").addEventListener("click",async()=>{await se(),U();const e=document.getElementById("results");e.classList.contains("hidden")||(setTimeout(()=>{e.scrollIntoView({behavior:"smooth",block:"start"})},100),setTimeout(()=>{const r=e.querySelectorAll(".bg-surface-card")[0];r&&(r.style.transition="box-shadow 0.4s ease, border-color 0.4s ease",r.style.boxShadow="0 0 0 3px rgba(26,115,232,0.25)",r.style.borderColor="var(--color-primary)",setTimeout(()=>{r.style.boxShadow="",r.style.borderColor=""},1500))},200))});document.getElementById("operation").addEventListener("change",()=>{S(),L()});const h=new URLSearchParams(window.location.search);h.has("t")&&(h.get("op")&&(document.getElementById("operation").value=h.get("op"),S()),h.get("ss")&&(v.value=h.get("ss")),document.getElementById("thickness").value=h.get("t")||"",h.get("shape")&&(b.value=h.get("shape"),I()),h.get("sf")&&(document.getElementById("safety").value=h.get("sf")),h.get("qty")&&(document.getElementById("qty").value=h.get("qty")),setTimeout(()=>{const e=f();e&&e.fields.forEach(t=>{const r=h.get(t.id);r&&(document.getElementById(`sf_${t.id}`).value=r)}),B()},100));document.getElementById("tableSearch").addEventListener("input",e=>{const t=e.target.value.toLowerCase();document.querySelectorAll(".mat-row").forEach(r=>{r.style.display=r.textContent.toLowerCase().includes(t)?"":"none"})});
