globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_DQCGUBU7.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const projectId = Astro2.params.id;
  const tab = Astro2.url.searchParams.get("tab") || "overview";
  const project = await db.prepare("SELECT p.*, c.company_name as customer_name FROM projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.id = ? AND p.user_id = ?").bind(projectId, user.id).first();
  if (!project) return Astro2.redirect("/workspace/projects");
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "add_note") {
      const content = form.get("content")?.toString().trim();
      if (content) {
        await db.prepare("INSERT INTO notes (id, user_id, project_id, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, projectId, content).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'note_added', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, projectId, `Added note to "${project.name}"`).run();
      }
      return Astro2.redirect(`/workspace/projects/${projectId}?tab=notes`);
    }
    if (action === "update_status") {
      const status = form.get("status")?.toString() || "active";
      await db.prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(status, projectId).run();
      return Astro2.redirect(`/workspace/projects/${projectId}`);
    }
    if (action === "delete") {
      await db.prepare("DELETE FROM projects WHERE id = ? AND user_id = ?").bind(projectId, user.id).run();
      return Astro2.redirect("/workspace/projects");
    }
  }
  const rfqs = tab === "rfqs" ? await db.prepare("SELECT * FROM rfqs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  const calculations = tab === "calculations" ? await db.prepare("SELECT * FROM saved_calculations WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  const notes = tab === "notes" ? await db.prepare("SELECT * FROM notes WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  const activity = tab === "activity" ? await db.prepare("SELECT * FROM activity WHERE entity_type = 'project' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20").bind(projectId, user.id).all() : null;
  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "calculations", label: "Calculations" },
    { id: "rfqs", label: "RFQs" },
    { id: "notes", label: "Notes" },
    { id: "activity", label: "Activity" }
  ];
  const statusColors = {
    active: "bg-success/10 text-success",
    completed: "bg-primary/10 text-primary",
    on_hold: "bg-warning/10 text-warning",
    cancelled: "bg-danger/10 text-danger"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": project.name, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <a href="/workspace/projects" class="text-sm text-text-muted hover:text-primary transition-colors">← Projects</a> <h1 class="text-2xl font-semibold mt-1">${project.name}</h1> <div class="flex items-center gap-3 mt-2"> <span${addAttribute(["text-xs px-2 py-0.5 rounded-full", statusColors[project.status] || statusColors.active], "class:list")}>${project.status}</span> ${project.customer_name && renderTemplate`<span class="text-xs text-text-muted">${project.customer_name}</span>`} <span class="text-xs text-text-muted">${(/* @__PURE__ */ new Date(project.created_at + "Z")).toLocaleDateString()}</span> </div> </div> <div class="flex gap-2"> <form method="POST"> <input type="hidden" name="action" value="update_status"> <select name="status" onchange="this.form.submit()" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-xs focus:outline-none focus:border-primary transition-colors"> <option value="active"${addAttribute(project.status === "active", "selected")}>Active</option> <option value="on_hold"${addAttribute(project.status === "on_hold", "selected")}>On Hold</option> <option value="completed"${addAttribute(project.status === "completed", "selected")}>Completed</option> <option value="cancelled"${addAttribute(project.status === "cancelled", "selected")}>Cancelled</option> </select> </form> <form method="POST" onsubmit="return confirm('Delete this project?')"> <input type="hidden" name="action" value="delete"> <button type="submit" class="px-3 py-2 border border-danger/30 text-danger rounded-lg text-xs hover:bg-danger/10 transition-colors">Delete</button> </form> </div> </div> <!-- Tabs --> <div class="border-b border-border overflow-x-auto"> <nav class="flex gap-0 min-w-max"> ${tabs.map((t) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}?tab=${t.id}`, "href")}${addAttribute(["px-4 py-3 text-sm border-b-2 transition-colors whitespace-nowrap", tab === t.id ? "border-primary text-primary font-medium" : "border-transparent text-text-muted hover:text-text"], "class:list")}> ${t.label} </a>`)} </nav> </div> <!-- Tab Content --> ${tab === "overview" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-6"> <h3 class="font-medium mb-2">Description</h3> <p class="text-sm text-text-muted">${project.description || "No description added."}</p> </div>`} ${tab === "calculations" && renderTemplate`<div> ${calculations?.results.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted text-sm">No calculations linked to this project.</p> <a href="/" class="inline-block mt-3 text-sm text-primary hover:underline">Go to calculators →</a> </div>` : renderTemplate`<div class="space-y-3"> ${calculations?.results.map((c) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"> <div class="flex items-center justify-between"> <div> <p class="text-sm font-medium">${c.name || c.calculator_type}</p> <p class="text-xs text-text-muted mt-0.5">${c.calculator_type} · ${(/* @__PURE__ */ new Date(c.created_at + "Z")).toLocaleDateString()}</p> </div> <a${addAttribute(`/workspace/calculations/${c.id}`, "href")} class="text-xs text-primary hover:underline">View</a> </div> </div>`)} </div>`} </div>`} ${tab === "rfqs" && renderTemplate`<div> ${rfqs?.results.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted text-sm">No RFQs linked to this project.</p> <a href="/workspace/rfqs/new" class="inline-block mt-3 text-sm text-primary hover:underline">Create an RFQ →</a> </div>` : renderTemplate`<div class="space-y-3"> ${rfqs?.results.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="block bg-surface-card border border-border rounded-xl p-4 hover:border-border-hover transition-colors"> <div class="flex items-center justify-between"> <div> <p class="text-sm font-medium">${r.rfq_number}</p> <p class="text-xs text-text-muted mt-0.5">${r.part_name} · ${r.status}</p> </div> ${r.due_date && renderTemplate`<span class="text-xs text-text-muted">${new Date(r.due_date).toLocaleDateString()}</span>`} </div> </a>`)} </div>`} </div>`} ${tab === "notes" && renderTemplate`<div class="space-y-4"> <form method="POST" class="bg-surface-card border border-border rounded-xl p-4"> <input type="hidden" name="action" value="add_note"> <textarea name="content" rows="3" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-3"></textarea> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Add Note</button> </form> ${notes?.results.length === 0 ? renderTemplate`<p class="text-center py-8 text-sm text-text-muted">No notes yet.</p>` : renderTemplate`<div class="space-y-3"> ${notes?.results.map((n) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"> <p class="text-sm whitespace-pre-wrap">${n.content}</p> <p class="text-xs text-text-muted mt-2">${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</p> </div>`)} </div>`} </div>`} ${tab === "activity" && renderTemplate`<div> ${activity?.results.length === 0 ? renderTemplate`<p class="text-center py-12 text-sm text-text-muted">No activity recorded yet.</p>` : renderTemplate`<div class="space-y-3"> ${activity?.results.map((a) => renderTemplate`<div class="flex items-start gap-3 pl-4 border-l-2 border-border"> <div> <p class="text-sm">${a.description}</p> <p class="text-xs text-text-muted mt-0.5">${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</p> </div> </div>`)} </div>`} </div>`} </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro";
const $$url = "/workspace/projects/[id]";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
