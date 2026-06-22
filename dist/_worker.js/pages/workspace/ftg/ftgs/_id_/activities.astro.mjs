globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../../../renderers.mjs';

function calculateProgress(activities) {
  const applicable = activities.filter((a) => a.applicable);
  const total = applicable.length;
  const completed = applicable.filter((a) => a.status === "completed").length;
  const overall = total > 0 ? Math.round(completed / total * 100) : 0;
  const phaseProgress = {};
  const phases = [...new Set(applicable.map((a) => a.phase_number))];
  for (const pn of phases) {
    const pa = applicable.filter((a) => a.phase_number === pn);
    const pc = pa.filter((a) => a.status === "completed").length;
    phaseProgress[pn] = pa.length > 0 ? Math.round(pc / pa.length * 100) : 0;
  }
  const current = applicable.find((a) => a.status !== "completed") || applicable[applicable.length - 1];
  const currentPhase = current?.phase_name || "";
  const currentActivity = current?.title || "";
  let delayDays = 0;
  const overdue = applicable.find((a) => a.status !== "completed" && a.plan_end_date && new Date(a.plan_end_date) < /* @__PURE__ */ new Date());
  if (overdue) {
    delayDays = Math.ceil((Date.now() - new Date(overdue.plan_end_date).getTime()) / 864e5);
  }
  return { overall, phaseProgress, currentPhase, currentActivity, delayDays };
}

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Activities = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Activities;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const ftgId = Astro2.params.id;
  const ftg = await db.prepare(
    `SELECT f.*, v.name as vendor_name, p.name as project_name FROM ftgs f LEFT JOIN vendors v ON f.vendor_id = v.id LEFT JOIN ftg_projects p ON f.project_id = p.id WHERE f.id = ? AND f.company_id = ? AND f.deleted_at IS NULL`
  ).bind(ftgId, companyId).first();
  if (!ftg) return Astro2.redirect("/workspace/ftg/ftgs/");
  const activities = await db.prepare(
    `SELECT * FROM ftg_activities WHERE ftg_id = ? AND deleted_at IS NULL ORDER BY phase_number, sequence`
  ).bind(ftgId).all();
  const progress = calculateProgress(activities.results);
  const phases = /* @__PURE__ */ new Map();
  for (const a of activities.results) {
    if (!phases.has(a.phase_number)) {
      phases.set(a.phase_number, { name: a.phase_name, activities: [] });
    }
    phases.get(a.phase_number).activities.push(a);
  }
  const phaseEntries = [...phases.entries()].sort((a, b) => a[0] - b[0]);
  function statusColor(s) {
    const m = { not_started: "bg-gray-500/20 text-gray-400", in_progress: "bg-blue-500/20 text-blue-400", completed: "bg-emerald-500/20 text-emerald-400", delayed: "bg-red-500/20 text-red-400", on_hold: "bg-amber-500/20 text-amber-400" };
    return m[s] || m.not_started;
  }
  function statusLabel(s) {
    return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `${ftg.ftg_number} \u2014 Activity Tracking`, "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-5"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/ftgs/" class="hover:text-text">FTG Register</a> <span>/</span> <a', ' class="hover:text-text">', '</a> <span>/</span> <span>Activities</span> </div> <h1 class="text-xl font-bold">', '</h1> <div class="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-text-muted"> <span>Vendor: <strong class="text-text">', '</strong></span> <span>Project: <strong class="text-text">', "</strong></span> ", ' </div> </div> </div> <!-- Progress KPI Strip --> <div class="grid grid-cols-2 sm:grid-cols-5 gap-3"> <div class="bg-surface-card border border-border rounded-xl p-3 text-center"> <div class="relative mx-auto w-11 h-11 mb-1"> <svg class="w-11 h-11 -rotate-90" viewBox="0 0 44 44"> <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="3.5" class="text-gray-700"></circle> <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="3.5" class="text-primary"', ' stroke-linecap="round"></circle> </svg> <span class="absolute inset-0 flex items-center justify-center text-[11px] font-bold">', '%</span> </div> <p class="text-[10px] text-text-muted">Overall</p> </div> <div class="bg-surface-card border border-border rounded-xl p-3"> <p class="text-xs font-medium text-primary truncate">', '</p> <p class="text-[10px] text-text-muted mt-0.5">Current Phase</p> </div> <div class="bg-surface-card border border-border rounded-xl p-3"> <p class="text-xs font-medium truncate">', '</p> <p class="text-[10px] text-text-muted mt-0.5">Current Activity</p> </div> <div class="bg-surface-card border border-border rounded-xl p-3 text-center"> <p', ">", '</p> <p class="text-[10px] text-text-muted">Delay Days</p> </div> <div class="bg-surface-card border border-border rounded-xl p-3 text-center"> <p class="text-xs font-medium">', '</p> <p class="text-[10px] text-text-muted mt-0.5">Target Completion</p> </div> </div> <!-- Phase Progress Overview --> <div class="bg-surface-card border border-border rounded-xl p-4"> <div class="flex items-center gap-4 overflow-x-auto"> ', ' </div> </div> <!-- Collapsible Phases --> <div class="space-y-3" id="phases-container"> ', " ", " </div> </div> <script>\n    // Collapsible phases\n    document.querySelectorAll('.phase-toggle').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const content = btn.nextElementSibling;\n        const chevron = btn.querySelector('.phase-chevron');\n        const isOpen = content.style.display !== 'none';\n        content.style.display = isOpen ? 'none' : '';\n        chevron.style.transform = isOpen ? 'rotate(-90deg)' : '';\n        btn.setAttribute('aria-expanded', String(!isOpen));\n      });\n    });\n  <\/script> "])), maybeRenderHead(), addAttribute(`/workspace/ftg/ftgs/${ftgId}/`, "href"), ftg.ftg_number, ftg.title, ftg.vendor_name || "\u2014", ftg.project_name || "\u2014", ftg.due_date && renderTemplate`<span>Target: <strong class="text-text">${ftg.due_date}</strong></span>`, addAttribute(`${progress.overall * 1.131} 113.1`, "stroke-dasharray"), progress.overall, progress.currentPhase || "\u2014", progress.currentActivity || "\u2014", addAttribute(["text-lg font-bold", progress.delayDays > 0 ? "text-danger" : "text-success"], "class:list"), progress.delayDays || 0, ftg.due_date || "\u2014", phaseEntries.map(([pn, phase]) => {
    const pct = progress.phaseProgress[pn] || 0;
    return renderTemplate`<div class="flex items-center gap-2 min-w-0 flex-1"> <div class="min-w-0 flex-1"> <div class="flex items-center justify-between mb-1"> <span class="text-[11px] font-medium truncate">Phase ${pn}</span> <span class="text-[10px] text-text-muted">${pct}%</span> </div> <div class="h-2 bg-gray-700 rounded-full overflow-hidden"> <div${addAttribute(["h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : pct > 0 ? "bg-primary" : "bg-gray-600"], "class:list")}${addAttribute(`width:${pct}%`, "style")}></div> </div> </div> ${pn < phaseEntries.length && renderTemplate`<svg class="w-4 h-4 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"></path></svg>`} </div>`;
  }), phaseEntries.map(([pn, phase]) => {
    const pct = progress.phaseProgress[pn] || 0;
    const completedCount = phase.activities.filter((a) => a.status === "completed").length;
    return renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"${addAttribute(pn, "data-phase")}> <!-- Phase Header (clickable) --> <button type="button" class="phase-toggle w-full flex items-center gap-3 px-4 py-3 hover:bg-surface-elevated/50 transition-colors text-left" aria-expanded="true"> <svg class="phase-chevron w-4 h-4 text-text-muted transition-transform shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"></path></svg> <div class="flex-1 min-w-0"> <span class="text-sm font-semibold">Phase ${pn} — ${phase.name}</span> </div> <div class="flex items-center gap-3 shrink-0"> <span class="text-xs text-text-muted">${completedCount}/${phase.activities.length}</span> <div class="w-20 h-2 bg-gray-700 rounded-full overflow-hidden"> <div${addAttribute(["h-full rounded-full", pct === 100 ? "bg-emerald-500" : pct > 0 ? "bg-primary" : ""], "class:list")}${addAttribute(`width:${pct}%`, "style")}></div> </div> <span class="text-xs font-medium w-8 text-right">${pct}%</span> </div> </button> <!-- Phase Activities Table --> <div class="phase-content border-t border-border"> <div class="overflow-x-auto"> <table class="w-full text-xs"> <thead> <tr class="border-b border-border/50 text-left bg-surface-elevated/30"> <th class="px-3 py-2 font-semibold text-text-muted uppercase w-8">#</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase min-w-[180px]">Activity</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase">Plan Start</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase">Plan End</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase">Actual Start</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase">Actual End</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase">Status</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase min-w-[120px]">Remarks</th> <th class="px-3 py-2 font-semibold text-text-muted uppercase w-10">Files</th> </tr> </thead> <tbody class="divide-y divide-border/50"> ${phase.activities.map((a) => {
      const isOverdue = a.plan_end_date && a.status !== "completed" && new Date(a.plan_end_date) < /* @__PURE__ */ new Date();
      return renderTemplate`<tr${addAttribute(["hover:bg-surface-elevated/20 transition-colors", isOverdue && "bg-red-500/5"], "class:list")}> <td class="px-3 py-2 text-text-muted">${a.sequence}</td> <td class="px-3 py-2"> <span${addAttribute(["font-medium", a.status === "completed" ? "line-through text-text-muted" : ""], "class:list")}>${a.title}</span> </td> <td class="px-3 py-2 text-text-muted">${a.plan_start_date || "\u2014"}</td> <td class="px-3 py-2 text-text-muted">${a.plan_end_date || "\u2014"}</td> <td class="px-3 py-2 text-text-muted">${a.actual_start_date || "\u2014"}</td> <td class="px-3 py-2 text-text-muted">${a.actual_end_date || "\u2014"}</td> <td class="px-3 py-2"> <span${addAttribute(["px-1.5 py-0.5 rounded text-[10px] font-medium", statusColor(a.status)], "class:list")}>${statusLabel(a.status)}</span> </td> <td class="px-3 py-2 text-text-muted truncate max-w-[150px]">${a.remarks || "\u2014"}</td> <td class="px-3 py-2 text-center"> <button type="button" class="p-1 rounded hover:bg-surface-elevated transition-colors"${addAttribute(a.id, "data-upload")} title="Upload file"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"></path></svg> </button> </td> </tr>`;
    })} </tbody> </table> </div> </div> </div>`;
  }), phaseEntries.length === 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-12 text-center"> <p class="text-text-muted">No activities configured. Seed from a workflow template to get started.</p> </div>`) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/[id]/activities.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/[id]/activities.astro";
const $$url = "/workspace/ftg/ftgs/[id]/activities/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Activities,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
