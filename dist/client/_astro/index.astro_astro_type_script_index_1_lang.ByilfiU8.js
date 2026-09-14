globalThis.process??={},globalThis.process.env??={},(function(){let e={on_track:{label:`On Track`,cls:`bg-green-500/15 text-green-400`},at_risk:{label:`At Risk`,cls:`bg-orange-500/15 text-orange-400`},delayed:{label:`Delayed`,cls:`bg-red-500/15 text-red-400`},completed:{label:`Completed`,cls:`bg-blue-500/15 text-blue-400`},on_hold:{label:`On Hold`,cls:`bg-gray-500/15 text-gray-400`}},t={critical:`bg-red-600/20 text-red-300`,high:`bg-orange-500/15 text-orange-400`,medium:`bg-yellow-500/15 text-yellow-400`,low:`bg-gray-500/15 text-gray-400`,none:`bg-gray-500/15 text-gray-400`},n={on_track:{icon:`✓`,cls:`text-green-400`},at_risk:{icon:`●`,cls:`text-orange-400`},blocked:{icon:`■`,cls:`text-red-400`}},r=e=>document.getElementById(e);function i(e){if(e==null)return``;let t=document.createElement(`div`);return t.textContent=String(e),t.innerHTML}function a(e){if(!e)return`—`;let t=new Date(e+`T00:00:00`);return isNaN(t.getTime())?`—`:t.toLocaleDateString(`en-IN`,{day:`2-digit`,month:`short`})}function o(e){return`/workspace/projects/${e}/`}function s(e,t){return`/workspace/projects/${e}/activities/${t}/`}function c(e,t,n){return`
      <div class="bg-surface-card border border-border rounded-xl px-4 py-3">
        <div class="text-xs text-text-muted">${i(e)}</div>
        <div class="text-lg font-bold ${n} mt-0.5">${i(t)}</div>
      </div>`}function l(e){r(`mw-driver-kpis`).innerHTML=[c(`My Active Projects`,e.active_projects,`text-primary`),c(`At Risk`,e.at_risk_projects,`text-orange-400`),c(`Overdue`,e.overdue_projects,`text-red-400`),c(`Blocked`,e.blocked_projects,`text-red-300`),c(`Upcoming Milestones`,e.upcoming_milestones,`text-blue-400`),c(`Open Risks`,e.open_risks,`text-yellow-400`)].join(``)}function u(n){let r=e[n.health]||e.on_track,a=n.days_overdue!==null&&n.days_overdue>0?`${n.days_overdue}d overdue`:n.days_remaining===null?`—`:`${n.days_remaining}d left`,s=n.days_overdue?`text-red-400`:`text-text-muted`;return`
      <a href="${i(o(n.project_id))}" class="block bg-surface-card border border-border rounded-xl p-4 hover:border-primary/30 transition-colors">
        <div class="flex items-start justify-between gap-2 mb-1.5">
          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${r.cls}">${i(r.label)}</span>
          ${n.risk_level&&n.risk_level!==`none`?`<span class="px-1.5 py-0.5 rounded text-[9px] font-medium ${t[n.risk_level]||t.none}">Risk: ${i(n.risk_level)}</span>`:``}
        </div>
        <div class="text-sm font-medium text-text truncate">${i(n.project_name)}</div>
        <div class="text-xs text-text-muted mt-0.5 truncate">${i(n.project_number)}${n.customer_name?` · `+i(n.customer_name):``}</div>
        ${n.current_phase?`<div class="text-[10px] text-text-muted mt-1">Phase: ${i(n.current_phase)}</div>`:``}
        <div class="mt-2 h-1.5 bg-surface-elevated rounded-full overflow-hidden">
          <div class="h-full bg-primary" style="width: ${Math.max(0,Math.min(100,n.progress_percentage))}%"></div>
        </div>
        <div class="flex items-center justify-between mt-2 text-[10px]">
          <span class="text-text-muted">${i(n.progress_percentage)}% · ${i(n.completed_tasks)}/${i(n.total_tasks)} tasks</span>
          <span class="${s}">${i(a)}</span>
        </div>
        ${n.overdue_tasks>0||n.blocked_tasks>0?`
        <div class="flex items-center gap-3 mt-1.5 text-[10px]">
          ${n.overdue_tasks>0?`<span class="text-red-400">${i(n.overdue_tasks)} overdue</span>`:``}
          ${n.blocked_tasks>0?`<span class="text-red-300">${i(n.blocked_tasks)} blocked</span>`:``}
        </div>`:``}
      </a>`}function d(e){let t=e.is_overdue?`text-red-400`:e.days_remaining!==null&&e.days_remaining<=7?`text-orange-400`:`text-text-muted`,n=e.is_overdue?`${Math.abs(e.days_remaining)}d overdue`:e.days_remaining===null?`No date`:`Due ${a(e.due_date)}`;return`
      <a href="${i(s(e.project_id,e.task_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.milestone_name)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)}</div>
        </div>
        <span class="text-[10px] font-medium whitespace-nowrap ${t}">${i(n)}</span>
      </a>`}function f(e){return`
      <a href="${i(o(e.project_id))}" class="flex items-start justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.risk_reason)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)} · ${i(String(e.risk_source).replace(/_/g,` `))}</div>
        </div>
        <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase whitespace-nowrap ${t[e.risk_level]||t.none}">${i(e.risk_level)}</span>
      </a>`}function p(e){return`
      <a href="${i(s(e.project_id,e.task_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.task_name)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)}${e.owner_name?` · `+i(e.owner_name):``}${e.department?` · `+i(e.department):``}</div>
        </div>
        <span class="text-[10px] font-medium text-red-400 whitespace-nowrap">${i(e.days_overdue)}d overdue</span>
      </a>`}function m(e){return`
      <a href="${i(s(e.project_id,e.task_id))}" class="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0 hover:bg-surface/40 rounded px-1">
        <div class="min-w-0">
          <div class="text-xs font-medium text-text truncate">${i(e.task_name)}</div>
          <div class="text-[10px] text-text-muted truncate">${i(e.project_number)}${e.owner_name?` · `+i(e.owner_name):``}${e.department?` · `+i(e.department):``}</div>
        </div>
        <span class="px-1.5 py-0.5 rounded text-[9px] font-medium bg-red-500/15 text-red-300 whitespace-nowrap">Blocked</span>
      </a>`}function h(e){let t=n[e.status]||n.on_track;return`
      <div class="flex items-center justify-between gap-2 py-1">
        <div class="min-w-0">
          <span class="text-xs text-text">${i(e.department_name||`Department`)}</span>
          <span class="text-[10px] text-text-muted ml-1.5">${i(e.project_number)}${e.primary_owner_name?` · `+i(e.primary_owner_name):``}</span>
        </div>
        <div class="flex items-center gap-2 text-[10px] whitespace-nowrap">
          ${e.overdue_tasks>0?`<span class="text-red-400">${i(e.overdue_tasks)} overdue</span>`:``}
          ${e.blocked_tasks>0?`<span class="text-red-300">${i(e.blocked_tasks)} blocked</span>`:``}
          <span class="${t.cls} font-bold">${t.icon}</span>
        </div>
      </div>`}function g(e,t,n,i){let a=r(e),o=r(t);!a||!o||(n&&n.length>0?(o.innerHTML=n.map(i).join(``),a.classList.remove(`hidden`)):a.classList.add(`hidden`))}function _(e){if(!e||!e.is_project_driver){r(`mw-driver-section`).classList.add(`hidden`);return}r(`mw-driver-section`).classList.remove(`hidden`),l(e.summary),r(`mw-driver-projects`).innerHTML=(e.projects||[]).map(u).join(``),g(`mw-driver-planning-wrap`,`mw-driver-planning`,e.planning_projects,u),g(`mw-driver-milestones-wrap`,`mw-driver-milestones`,e.milestones,d),g(`mw-driver-risks-wrap`,`mw-driver-risks`,e.risks,f),g(`mw-driver-overdue-wrap`,`mw-driver-overdue`,e.overdue_work,p),g(`mw-driver-blocked-wrap`,`mw-driver-blocked`,e.blocked_work,m),g(`mw-driver-depts-wrap`,`mw-driver-depts`,e.department_status,h)}async function v(){try{let e=await fetch(`/workspace/api/my-work-driver`);if(!e.ok)return;let t=await e.json();t&&t.success&&_(t.data)}catch(e){console.error(`[My Work Driver] load error:`,e)}}v()})();