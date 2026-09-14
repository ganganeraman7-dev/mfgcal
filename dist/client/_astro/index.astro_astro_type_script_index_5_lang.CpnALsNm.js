globalThis.process??={},globalThis.process.env??={},(function(){let e=e=>document.getElementById(e),t={on_track:{label:`On Track`,cls:`bg-green-500/15 text-green-400`,dot:`bg-green-400`},at_risk:{label:`At Risk`,cls:`bg-orange-500/15 text-orange-400`,dot:`bg-orange-400`},delayed:{label:`Delayed`,cls:`bg-red-500/15 text-red-400`,dot:`bg-red-400`},completed:{label:`Completed`,cls:`bg-blue-500/15 text-blue-400`,dot:`bg-blue-400`},on_hold:{label:`On Hold`,cls:`bg-gray-500/15 text-gray-400`,dot:`bg-gray-400`}},n={on_track:{icon:`✓`,cls:`text-green-400`},at_risk:{icon:`⚠`,cls:`text-orange-400`},blocked:{icon:`■`,cls:`text-red-400`}};function r(e){if(e==null)return``;let t=document.createElement(`div`);return t.textContent=String(e),t.innerHTML}function i(e){return`/workspace/projects/${e}/`}function a(e,t,n){return`
      <div class="bg-surface-card border border-border rounded-xl px-4 py-3">
        <div class="text-xs text-text-muted">${r(e)}</div>
        <div class="text-lg font-bold ${n} mt-0.5">${r(t)}</div>
      </div>`}function o(t){e(`mw-mgmt-portfolio-kpis`).innerHTML=[a(`Active Projects`,t.active_projects,`text-cyan-400`),a(`On Track`,t.on_track_projects,`text-green-400`),a(`At Risk`,t.at_risk_projects,`text-orange-400`),a(`Delayed`,t.delayed_projects,`text-red-400`),a(`Overall Progress`,(t.overall_progress||0)+`%`,`text-primary`),a(`Open Risks`,t.open_risks,t.open_risks>0?`text-yellow-400`:`text-text`)].join(``)}function s(n){let i=e(`mw-mgmt-portfolio-health-wrap`),a=e(`mw-mgmt-portfolio-health`);if(!i||!a)return;let o=[`on_track`,`at_risk`,`delayed`,`completed`,`on_hold`].filter(e=>(n[e]||0)>0).map(e=>{let i=t[e];return`<span class="inline-flex items-center gap-1.5 text-xs">
        <span class="w-2.5 h-2.5 rounded-full ${i.dot}"></span>
        <span class="text-text">${r(i.label)}</span>
        <span class="text-text-muted font-medium">${r(n[e])}</span>
      </span>`});if(o.length===0){i.classList.add(`hidden`);return}a.innerHTML=o.join(``),i.classList.remove(`hidden`)}function c(e){let n=t[e.health]||t.on_track,a=[e.project_number];return e.customer_name&&a.push(e.customer_name),e.project_lead_name&&a.push(`Lead: `+e.project_lead_name),`
      <a href="${r(i(e.project_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${r(e.project_name)}</div>
          <div class="text-[10px] text-text-muted truncate">${r(a.join(` · `))}</div>
        </div>
        <div class="flex items-center gap-2 whitespace-nowrap">
          ${e.overdue_tasks>0?`<span class="text-[10px] text-red-400">${r(e.overdue_tasks)} overdue</span>`:``}
          ${e.blocked_tasks>0?`<span class="text-[10px] text-red-300">${r(e.blocked_tasks)} blocked</span>`:``}
          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${n.cls}">${r(n.label)}</span>
        </div>
      </a>`}function l(e){let t=n[e.status]||n.on_track;return`
      <div class="flex items-center justify-between gap-2 py-1">
        <div class="min-w-0">
          <span class="text-xs text-text">${r(e.department_name||`Department`)}</span>
          <span class="text-[10px] text-text-muted ml-1.5">${r(e.project_count)} project${e.project_count===1?``:`s`}</span>
        </div>
        <div class="flex items-center gap-2 text-[10px] whitespace-nowrap">
          ${e.overdue_tasks>0?`<span class="text-red-400">${r(e.overdue_tasks)} overdue</span>`:``}
          ${e.blocked_tasks>0?`<span class="text-red-300">${r(e.blocked_tasks)} blocked</span>`:``}
          <span class="text-text-muted">${r(e.open_tasks)}/${r(e.total_tasks)} open</span>
          <span class="${t.cls} font-bold">${t.icon}</span>
        </div>
      </div>`}function u(t,n,r,i){let a=e(t),o=e(n);!a||!o||(r&&r.length>0?(o.innerHTML=r.map(i).join(``),a.classList.remove(`hidden`)):a.classList.add(`hidden`))}function d(t){if(!t||!t.is_management){e(`mw-mgmt-portfolio-section`).classList.add(`hidden`);return}e(`mw-mgmt-portfolio-section`).classList.remove(`hidden`),o(t.kpis),s(t.health_distribution||{}),u(`mw-mgmt-portfolio-atrisk-wrap`,`mw-mgmt-portfolio-atrisk`,t.at_risk_projects,c),u(`mw-mgmt-portfolio-overdue-wrap`,`mw-mgmt-portfolio-overdue`,t.overdue_projects,c),u(`mw-mgmt-portfolio-depts-wrap`,`mw-mgmt-portfolio-depts`,t.department_performance,l)}async function f(){try{let e=await fetch(`/workspace/api/my-work-management-portfolio`);if(!e.ok)return;let t=await e.json();t&&t.success&&d(t.data)}catch(e){console.error(`[My Work Management Portfolio] load error:`,e)}}f()})();