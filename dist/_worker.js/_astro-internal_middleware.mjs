globalThis.process ??= {}; globalThis.process.env ??= {};
import { d as defineMiddleware, s as sequence } from './chunks/render-context_D-sC3lzs.mjs';
import { a as getSessionIdFromCookie, v as validateSession } from './chunks/auth_DfvmtaFw.mjs';
import './chunks/astro-designed-error-pages_CvrMOPCr.mjs';
import './chunks/astro/server_mi8S-P_H.mjs';

const onRequest$2 = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (!pathname.startsWith("/workspace")) return next();
  if (pathname.startsWith("/workspace/login") || pathname.startsWith("/workspace/signup") || pathname.startsWith("/workspace/forgot-password") || pathname.startsWith("/workspace/reset-password") || pathname.startsWith("/workspace/demo-tour") || pathname.startsWith("/workspace/seed-demo") || pathname.startsWith("/workspace/auth")) {
    return next();
  }
  const db = context.locals.runtime?.env?.DB;
  if (!db) return next();
  const sessionId = getSessionIdFromCookie(context.request.headers.get("cookie"));
  if (!sessionId) return context.redirect("/workspace/login");
  const result = await validateSession(db, sessionId);
  if (!result) return context.redirect("/workspace/login");
  context.locals.user = result.user;
  context.locals.session = result.session;
  return next();
});

const onRequest$1 = (context, next) => {
  if (context.isPrerendered) {
    context.locals.runtime ??= {
      env: process.env
    };
  }
  return next();
};

const onRequest = sequence(
	onRequest$1,
	onRequest$2
	
);

export { onRequest };
