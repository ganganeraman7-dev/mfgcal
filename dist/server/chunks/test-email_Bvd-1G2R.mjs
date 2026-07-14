globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { N as createAstro, P as createComponent } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
import { r as sendEmail } from "./email_FUQxCmpw.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/test-email.astro
var test_email_exports = /* @__PURE__ */ __exportAll({
	default: () => $$TestEmail,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$TestEmail = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$TestEmail;
	const user = Astro.locals.user;
	if (!user || user.role !== "super_admin") return new Response("Forbidden", { status: 403 });
	const result = await sendEmail(env.BREVO_API_KEY, {
		to: "ramangangane1996.rg@gmail.com",
		subject: "MfgCal Email Test",
		html: "<h2>Test Email</h2><p>If you received this, email sending is working correctly.</p>"
	});
	return new Response(JSON.stringify(result, null, 2), { headers: { "Content-Type": "application/json" } });
}, "C:/Sheet Metal Calculator/src/pages/workspace/test-email.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/test-email.astro";
var $$url = "/workspace/test-email/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/test-email@_@astro
var page = () => test_email_exports;
//#endregion
export { page };
