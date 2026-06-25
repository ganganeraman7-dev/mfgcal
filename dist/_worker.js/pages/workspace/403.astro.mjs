globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead } from '../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$403 = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$403;
  const user = Astro2.locals.user;
  return renderTemplate`${user ? renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Access Denied", "user": user }, { "default": ($$result2) => renderTemplate`${maybeRenderHead()}<div class="flex flex-col items-center justify-center min-h-[50vh] text-center"><p class="text-7xl font-bold text-warning mb-4">403</p><h1 class="text-xl font-semibold mb-2">Access Denied</h1><p class="text-text-muted text-sm mb-6">Your role (<span class="font-medium">${user.role}</span>) does not have permission to access this resource.</p><a href="/workspace" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors">Back to Dashboard</a></div>` })}` : renderTemplate`<meta http-equiv="refresh" content="0;url=/workspace/login">`}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/403.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/403.astro";
const $$url = "/workspace/403/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$403,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
