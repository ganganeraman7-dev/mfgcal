globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../chunks/astro/server_mi8S-P_H.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const params = new URLSearchParams(Astro2.url.search);
  params.set("tab", "queue");
  return Astro2.redirect(`/workspace/analytics?${params.toString()}`);
}, "C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro";
const $$url = "/workspace/queue/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
	__proto__: null,
	default: $$Index,
	file: $$file,
	prerender,
	url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
