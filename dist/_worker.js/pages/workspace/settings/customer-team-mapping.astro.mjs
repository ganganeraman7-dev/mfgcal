globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute, g as renderScript } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$CustomerTeamMapping = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$CustomerTeamMapping;
  const user = Astro2.locals.user;
  if (!["owner", "admin", "super_admin"].includes(user.role)) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  if (!user.company_id) return Astro2.redirect("/workspace");
  let success = "";
  let error = "";
  let customers = { results: [] };
  let users = { results: [] };
  try {
    customers = await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? AND health_status = 'active' ORDER BY company_name").bind(user.company_id).all();
    users = await db.prepare("SELECT id, name, email, department FROM users WHERE company_id = ? AND status = 'active' ORDER BY name").bind(user.company_id).all();
  } catch (e) {
    console.error("[Customer Team Mapping] DB error:", e);
  }
  let departments = [];
  try {
    let defTemplate = await db.prepare("SELECT id FROM workflow_templates WHERE company_id = ? AND is_default = 1").bind(user.company_id).first();
    if (!defTemplate) defTemplate = await db.prepare("SELECT id FROM workflow_templates WHERE company_id = ? ORDER BY name LIMIT 1").bind(user.company_id).first();
    if (defTemplate) {
      const steps = await db.prepare("SELECT DISTINCT department_name FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence").bind(defTemplate.id).all();
      departments = (steps.results || []).map((s) => s.department_name);
    }
  } catch {
  }
  if (departments.length === 0) {
    try {
      const res = await db.prepare("SELECT department_name FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY department_name").bind(user.company_id).all();
      departments = (res.results || []).map((d) => d.department_name);
    } catch {
    }
  }
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "save_mapping") {
      const customerId = form.get("customer_id")?.toString();
      if (!customerId) {
        error = "Customer is required.";
      } else {
        await db.prepare("DELETE FROM customer_team_mappings WHERE company_id = ? AND customer_id = ?").bind(user.company_id, customerId).run();
        for (const dept of departments) {
          const userId = form.get(`dept_${dept}`)?.toString();
          if (userId) {
            await db.prepare("INSERT INTO customer_team_mappings (id, company_id, customer_id, department_name, user_id) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.company_id, customerId, dept, userId).run();
          }
        }
        const extraDepts = form.getAll("extra_dept_name");
        const extraUsers = form.getAll("extra_dept_user");
        for (let i = 0; i < extraDepts.length; i++) {
          const dName = extraDepts[i]?.toString().trim();
          const uId = extraUsers[i]?.toString();
          if (dName && uId) {
            await db.prepare("INSERT INTO customer_team_mappings (id, company_id, customer_id, department_name, user_id) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.company_id, customerId, dName, uId).run();
          }
        }
        return Astro2.redirect(`/workspace/settings/customer-team-mapping/?customer=${customerId}`);
      }
    }
    if (action === "delete_mapping") {
      const customerId = form.get("customer_id")?.toString();
      if (customerId) {
        await db.prepare("DELETE FROM customer_team_mappings WHERE company_id = ? AND customer_id = ?").bind(user.company_id, customerId).run();
        success = "Mapping deleted.";
      }
    }
  }
  const selectedCustomer = Astro2.url.searchParams.get("customer") || "";
  const isEditing = Astro2.url.searchParams.get("edit") === "1";
  let mappings = [];
  let allMappedCustomers = [];
  try {
    const res = await db.prepare("SELECT DISTINCT ctm.customer_id, c.company_name FROM customer_team_mappings ctm JOIN customers c ON ctm.customer_id = c.id WHERE ctm.company_id = ? ORDER BY c.company_name").bind(user.company_id).all();
    allMappedCustomers = res.results || [];
  } catch {
  }
  if (selectedCustomer) {
    try {
      const res = await db.prepare("SELECT ctm.department_name, ctm.user_id, u.name FROM customer_team_mappings ctm JOIN users u ON ctm.user_id = u.id WHERE ctm.company_id = ? AND ctm.customer_id = ? ORDER BY ctm.department_name").bind(user.company_id, selectedCustomer).all();
      mappings = res.results || [];
    } catch {
    }
  }
  const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Customer Team Mapping", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-3xl space-y-6"> <div> <a href="/workspace/settings" class="text-sm text-text-muted hover:text-primary">← Back to Settings</a> <h1 class="heading-1-workspace mt-2">Customer Team Mapping</h1> <p class="text-text-muted text-sm mt-1">Assign default team members per department for each customer. Auto-loaded when creating RFQs.</p> </div> ${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`} ${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`} ${departments.length === 0 && renderTemplate`<div class="p-4 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning">
No workflow template found. Please <a href="/workspace/settings/workflow-templates" class="underline">create a workflow template</a> first to define departments.
</div>`} <!-- Existing Mappings --> ${allMappedCustomers.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-3">Configured Customers</h2> <div class="flex flex-wrap gap-2"> ${allMappedCustomers.map((c) => renderTemplate`<a${addAttribute(`?customer=${c.customer_id}`, "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg border", selectedCustomer === c.customer_id ? "bg-primary text-white border-primary" : "border-border hover:border-primary text-text-muted hover:text-text"], "class:list")}> ${c.company_name} </a>`)} </div> </div>`} <!-- View/Edit Selected Customer Mapping --> ${selectedCustomer && mappings.length > 0 && !isEditing && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-5"> <div class="flex items-center justify-between mb-4"> <h2 class="text-sm font-semibold">Team for: ${allMappedCustomers.find((c) => c.customer_id === selectedCustomer)?.company_name}</h2> <div class="flex items-center gap-2"> <a${addAttribute(`?customer=${selectedCustomer}&edit=1`, "href")} class="text-xs px-3 py-1.5 border border-primary/30 text-primary rounded-lg hover:bg-primary/10">Edit</a> <form method="POST" onsubmit="return confirm('Remove this mapping?')"> <input type="hidden" name="action" value="delete_mapping"> <input type="hidden" name="customer_id"${addAttribute(selectedCustomer, "value")}> <button class="text-xs px-3 py-1.5 border border-danger/30 text-danger rounded-lg hover:bg-danger/10">Remove</button> </form> </div> </div> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-text-muted text-xs"> <th class="text-left py-2">Department</th><th class="text-left py-2">Assigned To</th> </tr></thead> <tbody> ${mappings.map((m) => renderTemplate`<tr class="border-b border-border/50"> <td class="py-2 font-medium">${m.department_name}</td> <td class="py-2">${m.name}</td> </tr>`)} </tbody> </table> </div>`} <!-- Create/Edit Mapping --> ${departments.length > 0 && renderTemplate`<details class="bg-surface-card border border-border rounded-xl"${addAttribute(allMappedCustomers.length === 0 || isEditing, "open")}> <summary class="px-6 py-4 cursor-pointer select-none font-semibold"> ${isEditing ? "Edit Team Mapping" : "Create Team Mapping"} </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="save_mapping"> <div> <label class="block text-sm font-medium mb-1">Customer *</label> <select name="customer_id" required${addAttribute(inputClass, "class")}> <option value="">Select customer</option> ${(customers.results || []).map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(c.id === selectedCustomer, "selected")}>${c.company_name}</option>`)} </select> </div> <div class="space-y-2"> <p class="text-sm font-medium">Assign Team Members</p> ${departments.map((dept) => {
    const existing = mappings.find((m) => m.department_name === dept);
    const deptLower = dept.toLowerCase();
    const deptUsers = (users.results || []).filter((u) => {
      if (!u.department) return false;
      const ud = u.department.toLowerCase();
      return ud === deptLower || deptLower.includes(ud) || ud.includes(deptLower);
    });
    return renderTemplate`<div class="grid grid-cols-[1fr_1fr] gap-3 items-center"> <span class="text-sm">${dept}</span> <select${addAttribute(`dept_${dept}`, "name")} class="px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"> <option value="">— Not assigned —</option> ${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(existing?.user_id === u.id, "selected")}>${u.name}</option>`)} </select> </div>`;
  })} <!-- Extra departments already saved --> ${mappings.filter((m) => !departments.includes(m.department_name)).map((m) => renderTemplate`<div class="grid grid-cols-[1fr_1fr] gap-3 items-center"> <input type="text" name="extra_dept_name"${addAttribute(m.department_name, "value")} class="px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"> <select name="extra_dept_user" class="px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"> <option value="">— Not assigned —</option> ${(users.results || []).map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(m.user_id === u.id, "selected")}>${u.name}</option>`)} </select> </div>`)} <!-- Add extra department rows (JS-driven) --> <div id="extra-depts"></div> <button type="button" id="btn-add-dept" class="text-xs text-primary hover:text-primary-hover font-medium mt-1">+ Add Department</button> <select id="all-users-source" class="hidden"> ${(users.results || []).map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name}</option>`)} </select> </div> <button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Save Mapping</button> </form> </div> </details>`} </div> ${renderScript($$result2, "C:/Sheet Metal Calculator/src/pages/workspace/settings/customer-team-mapping.astro?astro&type=script&index=0&lang.ts")} ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/customer-team-mapping.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/customer-team-mapping.astro";
const $$url = "/workspace/settings/customer-team-mapping/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$CustomerTeamMapping,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
