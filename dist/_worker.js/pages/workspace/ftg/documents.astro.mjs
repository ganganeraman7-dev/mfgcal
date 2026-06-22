globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../renderers.mjs';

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
  const companyId = user.company_id;
  const url = Astro2.url;
  const projectFilter = url.searchParams.get("project") || "";
  const ftgFilter = url.searchParams.get("ftg") || "";
  const typeFilter = url.searchParams.get("type") || "";
  const search = url.searchParams.get("q") || "";
  let where = "d.company_id = ? AND d.deleted_at IS NULL";
  const params = [companyId];
  if (projectFilter) {
    where += " AND d.project_id = ?";
    params.push(projectFilter);
  }
  if (ftgFilter) {
    where += " AND d.ftg_id = ?";
    params.push(ftgFilter);
  }
  if (typeFilter) {
    const typeMap = {
      pdf: ["application/pdf"],
      excel: ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      image: ["image/jpeg", "image/png", "image/gif", "image/webp", "image/bmp"],
      cad: ["application/octet-stream"],
      video: ["video/mp4", "video/avi", "video/quicktime", "video/webm"]
    };
    const mimes = typeMap[typeFilter];
    if (mimes) {
      where += ` AND d.file_type IN (${mimes.map(() => "?").join(",")})`;
      params.push(...mimes);
    }
  }
  if (search) {
    where += " AND (d.file_name LIKE ? OR d.description LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }
  const documents = await db.prepare(`
  SELECT d.*, u.name as uploader_name, p.name as project_name, f.ftg_number, f.title as ftg_title
  FROM ftg_documents d
  LEFT JOIN users u ON u.id = d.uploaded_by
  LEFT JOIN ftg_projects p ON p.id = d.project_id
  LEFT JOIN ftgs f ON f.id = d.ftg_id
  WHERE ${where}
  ORDER BY d.created_at DESC
  LIMIT 50
`).bind(...params).all();
  const [projects, ftgs] = await Promise.all([
    db.prepare("SELECT id, name FROM ftg_projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY name").bind(companyId).all(),
    db.prepare("SELECT id, ftg_number, title FROM ftgs WHERE company_id = ? AND deleted_at IS NULL ORDER BY ftg_number").bind(companyId).all()
  ]);
  function fileIcon(type) {
    if (type.includes("pdf")) return "\u{1F4C4}";
    if (type.includes("sheet") || type.includes("excel")) return "\u{1F4CA}";
    if (type.startsWith("image/")) return "\u{1F5BC}\uFE0F";
    if (type.startsWith("video/")) return "\u{1F3AC}";
    return "\u{1F4D0}";
  }
  function formatSize(bytes) {
    if (bytes > 1048576) return (bytes / 1048576).toFixed(1) + " MB";
    return Math.round(bytes / 1024) + " KB";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Documents", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-5"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">Documents</h1> <p class="text-text-muted text-sm mt-1">', " document", '</p> </div> <button type="button" id="upload-btn" class="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"></path></svg>\nUpload\n</button> </div> <!-- Filters --> <form method="get" class="flex flex-wrap gap-3 items-end"> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Search</label> <input type="text" name="q"', ' placeholder="File name..." class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm w-44"> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Project</label> <select name="project" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">FTG</label> <select name="ftg" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Type</label> <select name="type" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All</option> <option value="pdf"', '>PDF</option> <option value="excel"', '>Excel</option> <option value="image"', '>Images</option> <option value="cad"', '>CAD Files</option> <option value="video"', '>Videos</option> </select> </div> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Filter</button> <a href="/workspace/ftg/documents/" class="px-4 py-2 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-card">Reset</a> </form> <!-- Document Grid --> ', ' </div>  <div id="upload-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60"> <div class="bg-surface-elevated border border-border rounded-xl p-6 w-full max-w-md mx-4"> <h2 class="text-lg font-semibold mb-4">Upload Document</h2> <form id="upload-form" enctype="multipart/form-data"> <div class="space-y-3"> <div> <label class="text-xs text-text-muted font-medium">File</label> <input type="file" name="file" required accept=".pdf,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp,.dwg,.dxf,.step,.stp,.stl,.mp4,.avi,.mov,.webm,.zip,.rar" class="mt-1 block w-full text-sm border border-border rounded-lg p-2 bg-surface-card"> </div> <div> <label class="text-xs text-text-muted font-medium">Link to Project</label> <select name="project_id" class="mt-1 w-full bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">None</option> ', ' </select> </div> <div> <label class="text-xs text-text-muted font-medium">Link to FTG</label> <select name="ftg_id" class="mt-1 w-full bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">None</option> ', ` </select> </div> <div> <label class="text-xs text-text-muted font-medium">Description</label> <input type="text" name="description" class="mt-1 w-full bg-surface-card border border-border rounded-lg px-3 py-2 text-sm" placeholder="Optional description"> </div> </div> <div class="flex justify-end gap-2 mt-5"> <button type="button" id="upload-cancel" class="px-4 py-2 border border-border rounded-lg text-sm">Cancel</button> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium">Upload</button> </div> </form> </div> </div> <script>
    const modal = document.getElementById('upload-modal');
    document.getElementById('upload-btn').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('upload-cancel').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });

    document.getElementById('upload-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = new FormData(e.target);
      const res = await fetch('/workspace/ftg/documents/upload/', { method: 'POST', body: form });
      if (res.ok) location.reload();
      else alert('Upload failed');
    });
  <\/script> `])), maybeRenderHead(), documents.results.length, documents.results.length !== 1 ? "s" : "", addAttribute(search, "value"), projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(projectFilter === p.id, "selected")}>${p.name}</option>`), ftgs.results.map((f) => renderTemplate`<option${addAttribute(f.id, "value")}${addAttribute(ftgFilter === f.id, "selected")}>${f.ftg_number}</option>`), addAttribute(typeFilter === "pdf", "selected"), addAttribute(typeFilter === "excel", "selected"), addAttribute(typeFilter === "image", "selected"), addAttribute(typeFilter === "cad", "selected"), addAttribute(typeFilter === "video", "selected"), documents.results.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-12 text-center"> <p class="text-text-muted">No documents found. Upload your first file to get started.</p> </div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase w-8"></th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">File Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Linked To</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Size</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Uploaded By</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Actions</th> </tr></thead> <tbody class="divide-y divide-border"> ${documents.results.map((d) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="px-4 py-3 text-lg">${fileIcon(d.file_type)}</td> <td class="px-4 py-3"> <p class="font-medium">${d.file_name}</p> ${d.description && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${d.description}</p>`} </td> <td class="px-4 py-3 text-text-muted text-xs"> ${d.project_name && renderTemplate`<span class="block">📁 ${d.project_name}</span>`} ${d.ftg_number && renderTemplate`<span class="block">🔧 ${d.ftg_number}</span>`} ${!d.project_name && !d.ftg_number && "\u2014"} </td> <td class="px-4 py-3 text-text-muted">${formatSize(d.file_size)}</td> <td class="px-4 py-3 text-text-muted">${d.uploader_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${d.created_at?.slice(0, 10)}</td> <td class="px-4 py-3"> <div class="flex items-center gap-1"> <button type="button" class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Preview"${addAttribute(d.id, "data-preview")}> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg> </button> <a${addAttribute(`/workspace/ftg/documents/${d.id}/download/`, "href")} class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Download"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"></path></svg> </a> <button type="button" class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Version History"${addAttribute(d.id, "data-versions")}> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> </button> </div> </td> </tr>`)} </tbody> </table> </div> </div>`, projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}>${p.name}</option>`), ftgs.results.map((f) => renderTemplate`<option${addAttribute(f.id, "value")}>${f.ftg_number} — ${f.title}</option>`)) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/documents/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/documents/index.astro";
const $$url = "/workspace/ftg/documents/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
