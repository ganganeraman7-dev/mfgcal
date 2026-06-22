globalThis.process ??= {}; globalThis.process.env ??= {};
import { renderers } from './renderers.mjs';
import { c as createExports } from './chunks/server_DTLtOcix.mjs';
import { manifest } from './manifest_B2jBMnKT.mjs';

const serverIslandMap = new Map();;

const _page0 = () => import('./pages/_image/index.astro.mjs');
const _page1 = () => import('./pages/403.astro.mjs');
const _page2 = () => import('./pages/404.astro.mjs');
const _page3 = () => import('./pages/500.astro.mjs');
const _page4 = () => import('./pages/about-us.astro.mjs');
const _page5 = () => import('./pages/bend-allowance-calculator.astro.mjs');
const _page6 = () => import('./pages/blanks-per-sheet-calculator.astro.mjs');
const _page7 = () => import('./pages/coil-calculator.astro.mjs');
const _page8 = () => import('./pages/coil-id-calculator.astro.mjs');
const _page9 = () => import('./pages/coil-length-calculator.astro.mjs');
const _page10 = () => import('./pages/coil-od-calculator.astro.mjs');
const _page11 = () => import('./pages/coil-thickness-calculator.astro.mjs');
const _page12 = () => import('./pages/coil-weight-calculator.astro.mjs');
const _page13 = () => import('./pages/coil-width-calculator.astro.mjs');
const _page14 = () => import('./pages/contact-us.astro.mjs');
const _page15 = () => import('./pages/maintenance.astro.mjs');
const _page16 = () => import('./pages/material-cost-calculator.astro.mjs');
const _page17 = () => import('./pages/press-tonnage-calculator.astro.mjs');
const _page18 = () => import('./pages/privacy-policy.astro.mjs');
const _page19 = () => import('./pages/rfq-tracker.astro.mjs');
const _page20 = () => import('./pages/sheet-metal-calculator.astro.mjs');
const _page21 = () => import('./pages/steel-weight-calculator.astro.mjs');
const _page22 = () => import('./pages/terms-and-conditions.astro.mjs');
const _page23 = () => import('./pages/workspace/403.astro.mjs');
const _page24 = () => import('./pages/workspace/access-request.astro.mjs');
const _page25 = () => import('./pages/workspace/auth/callback.astro.mjs');
const _page26 = () => import('./pages/workspace/auth/google.astro.mjs');
const _page27 = () => import('./pages/workspace/calculations/api/save.astro.mjs');
const _page28 = () => import('./pages/workspace/calculations/_id_.astro.mjs');
const _page29 = () => import('./pages/workspace/calculations.astro.mjs');
const _page30 = () => import('./pages/workspace/customers/compare.astro.mjs');
const _page31 = () => import('./pages/workspace/customers/_id_.astro.mjs');
const _page32 = () => import('./pages/workspace/customers.astro.mjs');
const _page33 = () => import('./pages/workspace/demo-tour.astro.mjs');
const _page34 = () => import('./pages/workspace/forgot-password.astro.mjs');
const _page35 = () => import('./pages/workspace/ftg/api/update-activity.astro.mjs');
const _page36 = () => import('./pages/workspace/ftg/api/upload-file.astro.mjs');
const _page37 = () => import('./pages/workspace/ftg/convert.astro.mjs');
const _page38 = () => import('./pages/workspace/ftg/create-vendor.astro.mjs');
const _page39 = () => import('./pages/workspace/ftg/documents/upload.astro.mjs');
const _page40 = () => import('./pages/workspace/ftg/documents/_id_/download.astro.mjs');
const _page41 = () => import('./pages/workspace/ftg/documents.astro.mjs');
const _page42 = () => import('./pages/workspace/ftg/ftgs/new.astro.mjs');
const _page43 = () => import('./pages/workspace/ftg/ftgs/_id_/activities.astro.mjs');
const _page44 = () => import('./pages/workspace/ftg/ftgs/_id_/edit.astro.mjs');
const _page45 = () => import('./pages/workspace/ftg/ftgs/_id_.astro.mjs');
const _page46 = () => import('./pages/workspace/ftg/ftgs.astro.mjs');
const _page47 = () => import('./pages/workspace/ftg/projects/new.astro.mjs');
const _page48 = () => import('./pages/workspace/ftg/projects/_id_/edit.astro.mjs');
const _page49 = () => import('./pages/workspace/ftg/projects/_id_.astro.mjs');
const _page50 = () => import('./pages/workspace/ftg/projects.astro.mjs');
const _page51 = () => import('./pages/workspace/ftg/seed-demo.astro.mjs');
const _page52 = () => import('./pages/workspace/ftg/vendor.astro.mjs');
const _page53 = () => import('./pages/workspace/ftg/vendors/_id_.astro.mjs');
const _page54 = () => import('./pages/workspace/ftg/vendors.astro.mjs');
const _page55 = () => import('./pages/workspace/ftg.astro.mjs');
const _page56 = () => import('./pages/workspace/invitations.astro.mjs');
const _page57 = () => import('./pages/workspace/invite/accept.astro.mjs');
const _page58 = () => import('./pages/workspace/login.astro.mjs');
const _page59 = () => import('./pages/workspace/logout.astro.mjs');
const _page60 = () => import('./pages/workspace/notifications.astro.mjs');
const _page61 = () => import('./pages/workspace/onboarding/skip.astro.mjs');
const _page62 = () => import('./pages/workspace/onboarding.astro.mjs');
const _page63 = () => import('./pages/workspace/projects/new.astro.mjs');
const _page64 = () => import('./pages/workspace/projects/_id_.astro.mjs');
const _page65 = () => import('./pages/workspace/projects.astro.mjs');
const _page66 = () => import('./pages/workspace/resend-invite.astro.mjs');
const _page67 = () => import('./pages/workspace/reset-password.astro.mjs');
const _page68 = () => import('./pages/workspace/rfqs/costing-audit.astro.mjs');
const _page69 = () => import('./pages/workspace/rfqs/new.astro.mjs');
const _page70 = () => import('./pages/workspace/rfqs/pipeline.astro.mjs');
const _page71 = () => import('./pages/workspace/rfqs/_id_/attachments/_attachmentid_.astro.mjs');
const _page72 = () => import('./pages/workspace/rfqs/_id_/review-files/_fileid_.astro.mjs');
const _page73 = () => import('./pages/workspace/rfqs/_id_.astro.mjs');
const _page74 = () => import('./pages/workspace/rfqs.astro.mjs');
const _page75 = () => import('./pages/workspace/search.astro.mjs');
const _page76 = () => import('./pages/workspace/seed-demo.astro.mjs');
const _page77 = () => import('./pages/workspace/settings/audit-logs.astro.mjs');
const _page78 = () => import('./pages/workspace/settings/team.astro.mjs');
const _page79 = () => import('./pages/workspace/settings/templates.astro.mjs');
const _page80 = () => import('./pages/workspace/settings.astro.mjs');
const _page81 = () => import('./pages/workspace/signup.astro.mjs');
const _page82 = () => import('./pages/workspace.astro.mjs');
const _page83 = () => import('./pages/index.astro.mjs');
const pageMap = new Map([
    ["node_modules/@astrojs/cloudflare/dist/entrypoints/image-endpoint.js", _page0],
    ["src/pages/403.astro", _page1],
    ["src/pages/404.astro", _page2],
    ["src/pages/500.astro", _page3],
    ["src/pages/about-us.astro", _page4],
    ["src/pages/bend-allowance-calculator.astro", _page5],
    ["src/pages/blanks-per-sheet-calculator.astro", _page6],
    ["src/pages/coil-calculator.astro", _page7],
    ["src/pages/coil-id-calculator.astro", _page8],
    ["src/pages/coil-length-calculator.astro", _page9],
    ["src/pages/coil-od-calculator.astro", _page10],
    ["src/pages/coil-thickness-calculator.astro", _page11],
    ["src/pages/coil-weight-calculator.astro", _page12],
    ["src/pages/coil-width-calculator.astro", _page13],
    ["src/pages/contact-us.astro", _page14],
    ["src/pages/maintenance.astro", _page15],
    ["src/pages/material-cost-calculator.astro", _page16],
    ["src/pages/press-tonnage-calculator.astro", _page17],
    ["src/pages/privacy-policy.astro", _page18],
    ["src/pages/rfq-tracker.astro", _page19],
    ["src/pages/sheet-metal-calculator.astro", _page20],
    ["src/pages/steel-weight-calculator.astro", _page21],
    ["src/pages/terms-and-conditions.astro", _page22],
    ["src/pages/workspace/403.astro", _page23],
    ["src/pages/workspace/access-request.ts", _page24],
    ["src/pages/workspace/auth/callback.astro", _page25],
    ["src/pages/workspace/auth/google.ts", _page26],
    ["src/pages/workspace/calculations/api/save.astro", _page27],
    ["src/pages/workspace/calculations/[id]/index.astro", _page28],
    ["src/pages/workspace/calculations/index.astro", _page29],
    ["src/pages/workspace/customers/compare.astro", _page30],
    ["src/pages/workspace/customers/[id]/index.astro", _page31],
    ["src/pages/workspace/customers/index.astro", _page32],
    ["src/pages/workspace/demo-tour.astro", _page33],
    ["src/pages/workspace/forgot-password/index.astro", _page34],
    ["src/pages/workspace/ftg/api/update-activity.astro", _page35],
    ["src/pages/workspace/ftg/api/upload-file.astro", _page36],
    ["src/pages/workspace/ftg/convert.astro", _page37],
    ["src/pages/workspace/ftg/create-vendor.astro", _page38],
    ["src/pages/workspace/ftg/documents/upload.ts", _page39],
    ["src/pages/workspace/ftg/documents/[id]/download.ts", _page40],
    ["src/pages/workspace/ftg/documents/index.astro", _page41],
    ["src/pages/workspace/ftg/ftgs/new.astro", _page42],
    ["src/pages/workspace/ftg/ftgs/[id]/activities.astro", _page43],
    ["src/pages/workspace/ftg/ftgs/[id]/edit.astro", _page44],
    ["src/pages/workspace/ftg/ftgs/[id]/index.astro", _page45],
    ["src/pages/workspace/ftg/ftgs/index.astro", _page46],
    ["src/pages/workspace/ftg/projects/new.astro", _page47],
    ["src/pages/workspace/ftg/projects/[id]/edit.astro", _page48],
    ["src/pages/workspace/ftg/projects/[id]/index.astro", _page49],
    ["src/pages/workspace/ftg/projects/index.astro", _page50],
    ["src/pages/workspace/ftg/seed-demo.astro", _page51],
    ["src/pages/workspace/ftg/vendor/index.astro", _page52],
    ["src/pages/workspace/ftg/vendors/[id].astro", _page53],
    ["src/pages/workspace/ftg/vendors/index.astro", _page54],
    ["src/pages/workspace/ftg/index.astro", _page55],
    ["src/pages/workspace/invitations.ts", _page56],
    ["src/pages/workspace/invite/accept/index.astro", _page57],
    ["src/pages/workspace/login/index.astro", _page58],
    ["src/pages/workspace/logout/index.astro", _page59],
    ["src/pages/workspace/notifications.ts", _page60],
    ["src/pages/workspace/onboarding/skip.ts", _page61],
    ["src/pages/workspace/onboarding/index.astro", _page62],
    ["src/pages/workspace/projects/new.astro", _page63],
    ["src/pages/workspace/projects/[id]/index.astro", _page64],
    ["src/pages/workspace/projects/index.astro", _page65],
    ["src/pages/workspace/resend-invite.ts", _page66],
    ["src/pages/workspace/reset-password/index.astro", _page67],
    ["src/pages/workspace/rfqs/costing-audit.astro", _page68],
    ["src/pages/workspace/rfqs/new.astro", _page69],
    ["src/pages/workspace/rfqs/pipeline.astro", _page70],
    ["src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts", _page71],
    ["src/pages/workspace/rfqs/[id]/review-files/[fileId].ts", _page72],
    ["src/pages/workspace/rfqs/[id]/index.astro", _page73],
    ["src/pages/workspace/rfqs/index.astro", _page74],
    ["src/pages/workspace/search/index.astro", _page75],
    ["src/pages/workspace/seed-demo.ts", _page76],
    ["src/pages/workspace/settings/audit-logs.astro", _page77],
    ["src/pages/workspace/settings/team.astro", _page78],
    ["src/pages/workspace/settings/templates.astro", _page79],
    ["src/pages/workspace/settings/index.astro", _page80],
    ["src/pages/workspace/signup/index.astro", _page81],
    ["src/pages/workspace/index.astro", _page82],
    ["src/pages/index.astro", _page83]
]);

const _manifest = Object.assign(manifest, {
    pageMap,
    serverIslandMap,
    renderers,
    actions: () => import('./_noop-actions.mjs'),
    middleware: () => import('./_astro-internal_middleware.mjs')
});
const _exports = createExports(_manifest);
const __astrojsSsrVirtualEntry = _exports.default;

export { __astrojsSsrVirtualEntry as default, pageMap };
