globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, b as addAttribute, e as renderHead } from '../../chunks/astro/server_mi8S-P_H.mjs';
/* empty css                                  */
import { M as MANUFACTURING_PROCESSES, C as COMPANY_TYPES, I as INDUSTRIES } from '../../chunks/company-profile_Dd7lgU8n.mjs';
import { b as ASSIGNABLE_ROLES, R as ROLE_LABELS } from '../../chunks/rbac_kD9lRziG.mjs';
/* empty css                                    */
export { renderers } from '../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  if (!user) return Astro2.redirect("/workspace/login");
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const industry = form.get("industry")?.toString() || "";
    const companyType = form.get("company_type")?.toString() || "";
    const gst = form.get("gst_number")?.toString().trim() || "";
    const processes = form.getAll("processes").map((p) => p.toString());
    const inviteEmails = form.getAll("invite_email").map((e) => e.toString().trim().toLowerCase()).filter(Boolean);
    const inviteRoles = form.getAll("invite_role").map((r) => r.toString());
    if (user.company_id) {
      await db.prepare("UPDATE companies SET industry = ?, company_type = ?, manufacturing_processes = ?, gst_number = ? WHERE id = ?").bind(industry || null, companyType || null, processes.length ? JSON.stringify(processes) : null, gst || null, user.company_id).run();
      for (let i = 0; i < inviteEmails.length; i++) {
        const email = inviteEmails[i];
        const role = inviteRoles[i] || "viewer";
        if (!email.includes("@")) continue;
        const id = crypto.randomUUID();
        const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
        try {
          await db.prepare("INSERT INTO invitations (id, company_id, email, role, invited_by, status, expires_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").bind(id, user.company_id, email, role, user.id, expires).run();
        } catch {
        }
      }
    }
    await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
    return Astro2.redirect("/workspace");
  }
  const companyName = user.company || "your workspace";
  return renderTemplate(_a || (_a = __template([`<html lang="en" data-astro-cid-pomgs4g7> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>(function(){if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')})()<\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>Set Up Your Workspace \u2014 MfgCal</title><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">`, '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen flex items-center justify-center p-4" data-astro-cid-pomgs4g7> <div class="w-full max-w-xl" data-astro-cid-pomgs4g7> <!-- Header --> <div class="text-center mb-6" data-astro-cid-pomgs4g7> <p class="text-2xl font-semibold" data-astro-cid-pomgs4g7>MfgCal</p> <p class="text-text-muted text-sm mt-1" data-astro-cid-pomgs4g7>Set up ', '</p> </div> <!-- Progress --> <div class="flex items-center justify-center gap-2 mb-8" data-astro-cid-pomgs4g7> <div class="progress-dot done" id="dot-0" data-astro-cid-pomgs4g7></div> <div class="w-8 h-px bg-border" data-astro-cid-pomgs4g7></div> <div class="progress-dot" id="dot-1" data-astro-cid-pomgs4g7></div> <div class="w-8 h-px bg-border" data-astro-cid-pomgs4g7></div> <div class="progress-dot" id="dot-2" data-astro-cid-pomgs4g7></div> <div class="w-8 h-px bg-border" data-astro-cid-pomgs4g7></div> <div class="progress-dot" id="dot-3" data-astro-cid-pomgs4g7></div> </div> <form method="POST" id="onboarding-form" data-astro-cid-pomgs4g7> <div class="bg-surface-card border border-border rounded-xl p-8" data-astro-cid-pomgs4g7> <!-- STEP 1: Company Profile --> <div class="step active" id="step-0" data-astro-cid-pomgs4g7> <p class="text-xs text-primary font-medium mb-2" data-astro-cid-pomgs4g7>Step 1 of 4</p> <h2 class="text-xl font-semibold mb-1" data-astro-cid-pomgs4g7>Tell us about your company</h2> <p class="text-sm text-text-muted mb-6" data-astro-cid-pomgs4g7>This helps us customize your experience.</p> <div class="space-y-4" data-astro-cid-pomgs4g7> <div data-astro-cid-pomgs4g7> <label class="block text-sm font-medium mb-1.5" data-astro-cid-pomgs4g7>Industry</label> <select name="industry" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" data-astro-cid-pomgs4g7> <option value="" data-astro-cid-pomgs4g7>Select your industry...</option> ', ' </select> </div> <div data-astro-cid-pomgs4g7> <label class="block text-sm font-medium mb-1.5" data-astro-cid-pomgs4g7>Company Type</label> <select name="company_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" data-astro-cid-pomgs4g7> <option value="" data-astro-cid-pomgs4g7>What best describes your company?</option> ', ' </select> </div> <div data-astro-cid-pomgs4g7> <label class="block text-sm font-medium mb-1.5" data-astro-cid-pomgs4g7>GST Number <span class="text-text-muted font-normal" data-astro-cid-pomgs4g7>(optional)</span></label> <input type="text" name="gst_number" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" placeholder="27AAACX0000X1ZX" data-astro-cid-pomgs4g7> </div> </div> <div class="flex justify-end mt-8" data-astro-cid-pomgs4g7> <button type="button" class="btn-next px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium" data-astro-cid-pomgs4g7>Continue \u2192</button> </div> </div> <!-- STEP 2: Manufacturing Processes --> <div class="step" id="step-1" data-astro-cid-pomgs4g7> <p class="text-xs text-primary font-medium mb-2" data-astro-cid-pomgs4g7>Step 2 of 4</p> <h2 class="text-xl font-semibold mb-1" data-astro-cid-pomgs4g7>What processes do you use?</h2> <p class="text-sm text-text-muted mb-6" data-astro-cid-pomgs4g7>Select all that apply. This powers your workflow templates.</p> <div class="flex flex-wrap gap-2" id="process-grid" data-astro-cid-pomgs4g7> ', ' </div> <div id="process-inputs" data-astro-cid-pomgs4g7></div> <div class="flex justify-between mt-8" data-astro-cid-pomgs4g7> <button type="button" class="btn-prev px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated" data-astro-cid-pomgs4g7>\u2190 Back</button> <button type="button" class="btn-next px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium" data-astro-cid-pomgs4g7>Continue \u2192</button> </div> </div> <!-- STEP 3: Team Invites --> <div class="step" id="step-2" data-astro-cid-pomgs4g7> <p class="text-xs text-primary font-medium mb-2" data-astro-cid-pomgs4g7>Step 3 of 4</p> <h2 class="text-xl font-semibold mb-1" data-astro-cid-pomgs4g7>Invite your team</h2> <p class="text-sm text-text-muted mb-6" data-astro-cid-pomgs4g7>Collaborate on RFQs with your engineering, costing, and sales teams.</p> <div id="invite-list" class="space-y-3" data-astro-cid-pomgs4g7> <div class="flex gap-2" data-astro-cid-pomgs4g7> <input type="email" name="invite_email" placeholder="colleague@company.com" class="flex-1 px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" data-astro-cid-pomgs4g7> <select name="invite_role" class="px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm" data-astro-cid-pomgs4g7> ', ` <option value="viewer" data-astro-cid-pomgs4g7>Viewer</option> </select> </div> </div> <button type="button" id="add-invite" class="mt-3 text-sm text-primary hover:underline" data-astro-cid-pomgs4g7>+ Add another</button> <div class="flex justify-between mt-8" data-astro-cid-pomgs4g7> <button type="button" class="btn-prev px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated" data-astro-cid-pomgs4g7>\u2190 Back</button> <div class="flex gap-3" data-astro-cid-pomgs4g7> <button type="button" class="btn-next px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated" data-astro-cid-pomgs4g7>Skip for now</button> <button type="button" class="btn-next px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium" data-astro-cid-pomgs4g7>Continue \u2192</button> </div> </div> </div> <!-- STEP 4: Workflow Recommendation --> <div class="step" id="step-3" data-astro-cid-pomgs4g7> <p class="text-xs text-primary font-medium mb-2" data-astro-cid-pomgs4g7>Step 4 of 4</p> <h2 class="text-xl font-semibold mb-1" data-astro-cid-pomgs4g7>Your recommended workflow</h2> <p class="text-sm text-text-muted mb-6" data-astro-cid-pomgs4g7>Based on your company profile, here's your suggested RFQ workflow.</p> <div class="bg-surface-elevated border border-border rounded-lg p-5" data-astro-cid-pomgs4g7> <div class="space-y-3" id="workflow-steps" data-astro-cid-pomgs4g7> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>1</div><span class="text-sm" data-astro-cid-pomgs4g7>RFQ Received</span></div> <div class="ml-3.5 w-px h-4 bg-border" data-astro-cid-pomgs4g7></div> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>2</div><span class="text-sm" data-astro-cid-pomgs4g7>Engineering Review</span></div> <div class="ml-3.5 w-px h-4 bg-border" data-astro-cid-pomgs4g7></div> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>3</div><span class="text-sm" data-astro-cid-pomgs4g7>Costing Review</span></div> <div class="ml-3.5 w-px h-4 bg-border" data-astro-cid-pomgs4g7></div> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>4</div><span class="text-sm" data-astro-cid-pomgs4g7>Quality Review</span></div> <div class="ml-3.5 w-px h-4 bg-border" data-astro-cid-pomgs4g7></div> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>5</div><span class="text-sm" data-astro-cid-pomgs4g7>Management Approval</span></div> <div class="ml-3.5 w-px h-4 bg-border" data-astro-cid-pomgs4g7></div> <div class="flex items-center gap-3" data-astro-cid-pomgs4g7><div class="w-7 h-7 rounded-full bg-success/20 text-success flex items-center justify-center text-xs font-semibold" data-astro-cid-pomgs4g7>\u2713</div><span class="text-sm font-medium" data-astro-cid-pomgs4g7>Quote Sent</span></div> </div> </div> <div class="flex justify-between mt-8" data-astro-cid-pomgs4g7> <button type="button" class="btn-prev px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated" data-astro-cid-pomgs4g7>\u2190 Back</button> <button type="submit" class="px-8 py-3 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-semibold" data-astro-cid-pomgs4g7>Start Using MfgCal \u{1F680}</button> </div> </div> </div> </form> <p class="text-center mt-4" data-astro-cid-pomgs4g7><button type="button" id="skip-all" class="text-xs text-text-muted hover:text-primary" data-astro-cid-pomgs4g7>Skip setup, go to dashboard \u2192</button></p> </div> <script>
  (function() {
    let step = 0;
    const steps = document.querySelectorAll('.step');
    const dots = [0,1,2,3].map(i => document.getElementById('dot-' + i));

    function showStep(n) {
      steps.forEach((s, i) => { s.classList.toggle('active', i === n); });
      dots.forEach((d, i) => { d.classList.toggle('done', i <= n); });
      step = n;
    }

    document.querySelectorAll('.btn-next').forEach(btn => btn.addEventListener('click', () => { if (step < 3) showStep(step + 1); }));
    document.querySelectorAll('.btn-prev').forEach(btn => btn.addEventListener('click', () => { if (step > 0) showStep(step - 1); }));

    // Process tags
    const processInputs = document.getElementById('process-inputs');
    document.querySelectorAll('.process-tag').forEach(tag => {
      tag.addEventListener('click', () => {
        tag.classList.toggle('selected');
        // Rebuild hidden inputs
        processInputs.innerHTML = '';
        document.querySelectorAll('.process-tag.selected').forEach(s => {
          const inp = document.createElement('input');
          inp.type = 'hidden'; inp.name = 'processes'; inp.value = s.dataset.value;
          processInputs.appendChild(inp);
        });
      });
    });

    // Add invite row
    document.getElementById('add-invite')?.addEventListener('click', () => {
      const list = document.getElementById('invite-list');
      const row = list.children[0].cloneNode(true);
      row.querySelector('input').value = '';
      list.appendChild(row);
    });

    // Skip all
    document.getElementById('skip-all')?.addEventListener('click', async () => {
      await fetch('/workspace/onboarding/skip', { method: 'POST' });
      window.location.href = '/workspace';
    });
  })();
  <\/script> </body> </html>`])), renderHead(), companyName, INDUSTRIES.map((i) => renderTemplate`<option${addAttribute(i, "value")} data-astro-cid-pomgs4g7>${i}</option>`), COMPANY_TYPES.map((t) => renderTemplate`<option${addAttribute(t, "value")} data-astro-cid-pomgs4g7>${t}</option>`), MANUFACTURING_PROCESSES.map((p) => renderTemplate`<span class="process-tag"${addAttribute(p, "data-value")} data-astro-cid-pomgs4g7>${p}</span>`), ASSIGNABLE_ROLES.filter((r) => r !== "viewer").map((r) => renderTemplate`<option${addAttribute(r, "value")} data-astro-cid-pomgs4g7>${ROLE_LABELS[r]}</option>`));
}, "C:/Sheet Metal Calculator/src/pages/workspace/onboarding/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/onboarding/index.astro";
const $$url = "/workspace/onboarding/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
