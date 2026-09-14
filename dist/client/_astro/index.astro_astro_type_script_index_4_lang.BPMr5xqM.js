globalThis.process??={},globalThis.process.env??={},(function(){let e=e=>document.getElementById(e),t={on_track:{label:`On Track`,cls:`bg-green-500/15 text-green-400`,dot:`bg-green-400`},at_risk:{label:`At Risk`,cls:`bg-orange-500/15 text-orange-400`,dot:`bg-orange-400`},delayed:{label:`Delayed`,cls:`bg-red-500/15 text-red-400`,dot:`bg-red-400`},completed:{label:`Completed`,cls:`bg-blue-500/15 text-blue-400`,dot:`bg-blue-400`},on_hold:{label:`On Hold`,cls:`bg-gray-500/15 text-gray-400`,dot:`bg-gray-400`}},n={critical:`bg-red-600/20 text-red-300`,high:`bg-orange-500/15 text-orange-400`,medium:`bg-yellow-500/15 text-yellow-400`,low:`bg-gray-500/15 text-gray-400`,none:`bg-gray-500/15 text-gray-400`},r={on_track:{icon:`✓`,cls:`text-green-400`},at_risk:{icon:`⚠`,cls:`text-orange-400`},blocked:{icon:`■`,cls:`text-red-400`}};function i(e){if(e==null)return``;let t=document.createElement(`div`);return t.textContent=String(e),t.innerHTML}function a(e){if(!e)return`—`;let t=new Date(String(e).slice(0,10)+`T00:00:00`);return isNaN(t.getTime())?`—`:t.toLocaleDateString(`en-IN`,{day:`2-digit`,month:`short`})}function o(e){return`/workspace/projects/${e}/`}function s(e,t){return`/workspace/projects/${e}/activities/${t}/`}function c(e,t,n){return`
      <div class="bg-surface-card border border-border rounded-xl px-4 py-3">
        <div class="text-xs text-text-muted">${i(e)}</div>
        <div class="text-lg font-bold ${n} mt-0.5">${i(t)}</div>
      </div>`}function l(t){e(`mw-portfolio-kpis`).innerHTML=[c(`Projects I Lead`,t.active_projects,`text-indigo-400`),c(`On Track`,t.on_track_projects,`text-green-400`),c(`At Risk`,t.at_risk_projects,`text-orange-400`),c(`Delayed`,t.delayed_projects,`text-red-400`),c(`Overall Progress`,(t.overall_progress||0)+`%`,`text-primary`),c(`Open Risks`,t.open_risks,t.open_risks>0?`text-yellow-400`:`text-text`)].join(``)}function u(n){let r=e(`mw-portfolio-health-wrap`),a=e(`mw-portfolio-health`);if(!r||!a)return;let o=[`on_track`,`at_risk`,`delayed`,`completed`,`on_hold`].filter(e=>(n[e]||0)>0).map(e=>{let r=t[e];return`<span class="inline-flex items-center gap-1.5 text-xs">
        <span class="w-2.5 h-2.5 rounded-full ${r.dot}"></span>
        <span class="text-text">${i(r.label)}</span>
        <span class="text-text-muted font-medium">${i(n[e])}</span>
      </span>`});if(o.length===0){r.classList.add(`hidden`);return}a.innerHTML=o.join(``),r.classList.remove(`hidden`)}function d(e,t){if(t){let t=e.on_time?`text-green-400`:`text-orange-400`;return`
        <a href="${i(s(e.project_id,e.task_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
          <div class="min-w-0">
            <div class="text-xs font-medium text-text truncate">${i(e.milestone_name)}</div>
            <div class="text-[10px] text-text-muted truncate">${i(e.project_number)} · done ${a(e.completed_date)}</div>
          </div>
          <span class="text-[10px] font-medium whitespace-nowrap ${t}">${e.on_time?`On time`:`Late`}</span>
        </a>`}let n=e.is_overdue?`text-red-400`:e.days_remaining!==null&&e.days_remaining<=7?`text-orange-400`:`text-text-muted`,r=e.is_overdue?`${Math.abs(e.days_remaining)}d overdue`:e.days_remaining===null?`No date`:`Due ${a(e.due_date)}`;return`
      <a href="${i(s(e.project_id,e.task_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.milestone_name)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)}</div>
        </div>
        <span class="text-[10px] font-medium whitespace-nowrap ${n}">${i(r)}</span>
      </a>`}function f(t){let n=e(`mw-portfolio-milestones-wrap`),r=e(`mw-portfolio-milestones`),i=e(`mw-portfolio-milestones-summary`);if(!n||!r)return;let a=t.overdue||[],o=t.upcoming||[],s=t.recently_completed||[];if(a.length===0&&o.length===0&&s.length===0){n.classList.add(`hidden`);return}if(i){let e=[];e.push(`${t.upcoming_count} upcoming`),e.push(`${t.overdue_count} overdue`),t.on_time_rate!==null&&t.on_time_rate!==void 0&&e.push(`${t.on_time_rate}% on-time (30d)`),i.textContent=e.join(` · `)}r.innerHTML=[].concat(a.slice(0,8).map(e=>d(e,!1)),o.slice(0,8).map(e=>d(e,!1)),s.slice(0,5).map(e=>d(e,!0))).join(``),n.classList.remove(`hidden`)}function p(e){return`
      <a href="${i(o(e.project_id))}" class="flex items-start justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.risk_reason)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)} · ${i(String(e.risk_source).replace(/_/g,` `))}</div>
        </div>
        <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase whitespace-nowrap ${n[e.risk_level]||n.none}">${i(e.risk_level)}</span>
      </a>`}function m(e){let t=r[e.status]||r.on_track;return`
      <div class="flex items-center justify-between gap-2 py-1">
        <div class="min-w-0">
          <span class="text-xs text-text">${i(e.department_name||`Department`)}</span>
          <span class="text-[10px] text-text-muted ml-1.5">${i(e.project_count)} project${e.project_count===1?``:`s`}</span>
        </div>
        <div class="flex items-center gap-2 text-[10px] whitespace-nowrap">
          ${e.overdue_tasks>0?`<span class="text-red-400">${i(e.overdue_tasks)} overdue</span>`:``}
          ${e.blocked_tasks>0?`<span class="text-red-300">${i(e.blocked_tasks)} blocked</span>`:``}
          <span class="text-text-muted">${i(e.open_tasks)}/${i(e.total_tasks)} open</span>
          <span class="${t.cls} font-bold">${t.icon}</span>
        </div>
      </div>`}function h(e){let n=(e.projects||[]).map(e=>{let n=t[e.health]||t.on_track;return`
        <a href="${i(o(e.project_id))}" class="flex items-center justify-between gap-2 py-1 pl-3 border-l-2 border-border/60 hover:bg-surface/40 rounded-r">
          <div class="min-w-0">
            <span class="text-xs text-text">${i(e.project_name)}</span>
            <span class="text-[10px] text-text-muted ml-1">${i(e.project_number)}${e.rfq_count>0?` · `+i(e.rfq_count)+` RFQ`+(e.rfq_count===1?``:`s`):``}</span>
          </div>
          <div class="flex items-center gap-2 whitespace-nowrap">
            ${e.open_risks>0?`<span class="text-[10px] text-yellow-400">${i(e.open_risks)} risk${e.open_risks===1?``:`s`}</span>`:``}
            <span class="text-[10px] text-text-muted">${i(e.progress_percentage)}%</span>
            <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${n.cls}">${i(n.label)}</span>
          </div>
        </a>`}).join(``);return`
      <div class="border border-border/60 rounded-lg p-3">
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="min-w-0">
            <span class="text-sm font-medium text-text">${i(e.customer_name||`No customer`)}</span>
            <span class="text-[10px] text-text-muted ml-1.5">${i(e.project_count)} project${e.project_count===1?``:`s`} · ${i(e.rfq_count)} RFQ${e.rfq_count===1?``:`s`}</span>
          </div>
          <span class="text-[10px] text-text-muted whitespace-nowrap">${i(e.overall_progress)}% overall</span>
        </div>
        <div class="space-y-1">${n}</div>
      </div>`}function g(t,n,r,i){let a=e(t),o=e(n);!a||!o||(r&&r.length>0?(o.innerHTML=r.map(i).join(``),a.classList.remove(`hidden`)):a.classList.add(`hidden`))}function _(t){if(!t||!t.is_project_lead){e(`mw-portfolio-section`).classList.add(`hidden`);return}e(`mw-portfolio-section`).classList.remove(`hidden`),l(t.kpis),u(t.health_distribution||{}),f(t.milestone_performance||{}),g(`mw-portfolio-risks-wrap`,`mw-portfolio-risks`,t.risks,p),g(`mw-portfolio-depts-wrap`,`mw-portfolio-depts`,t.department_performance,m),g(`mw-portfolio-customers-wrap`,`mw-portfolio-customers`,t.customer_rollups,h)}async function v(){try{let e=await fetch(`/workspace/api/my-work-portfolio`);if(!e.ok)return;let t=await e.json();t&&t.success&&_(t.data)}catch(e){console.error(`[My Work Portfolio] load error:`,e)}}v()})();