globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { l as getDriverWorkspace } from "./project-driver-workspace-service_BlLG5gJe.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/my-work-driver.ts
var my_work_driver_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "UNAUTHORIZED",
			message: "Authentication required. Please log in."
		}
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	if (!user.company_id) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "FORBIDDEN",
			message: "You must belong to a workspace to access your projects."
		}
	}), {
		status: 403,
		headers: { "Content-Type": "application/json" }
	});
	try {
		const workspace = await getDriverWorkspace(env.DB, user.company_id, user.id);
		return new Response(JSON.stringify({
			success: true,
			data: workspace,
			generated_at: (/* @__PURE__ */ new Date()).toISOString()
		}), {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store, no-cache, must-revalidate, private"
			}
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Unknown failure";
		console.error("[My Work Driver API] Composition failure:", message);
		return new Response(JSON.stringify({
			success: false,
			error: {
				code: "COMPOSITION_FAILURE",
				message: "Failed to load your Project Driver workspace. Please try again."
			}
		}), {
			status: 500,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store"
			}
		});
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/my-work-driver@_@ts
var page = () => my_work_driver_exports;
//#endregion
export { page };
