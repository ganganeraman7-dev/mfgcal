globalThis.process ??= {}; globalThis.process.env ??= {};
import { g as getSupabaseClient } from '../../../chunks/supabase_DrQRH-Y9.mjs';
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const GET = async ({ locals, url }) => {
  try {
    const supabase = getSupabaseClient(locals.runtime.env);
    const redirectTo = `${url.origin}/workspace/auth/callback`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        scopes: "openid email profile"
      }
    });
    if (error || !data.url) {
      return new Response(JSON.stringify({ error: error?.message || "No URL" }), { status: 500 });
    }
    return Response.redirect(data.url, 302);
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
