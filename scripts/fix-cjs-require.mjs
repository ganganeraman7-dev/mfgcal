/**
 * Post-build script: Fix Rolldown CJS __require for Cloudflare Workers
 *
 * ROOT CAUSE:
 *   ExcelJS is a CJS library that uses require("crypto"), require("stream"),
 *   require("buffer"), require("util"), require("events"), require("zlib"), etc.
 *   Rolldown bundles these as __require() calls, but defines __require as a stub
 *   that throws "require() is not supported".
 *
 *   However, Cloudflare Workers with nodejs_compat (compat date >= 2024-09-23)
 *   DOES support Node.js built-in modules at runtime. The bundler just doesn't
 *   know how to resolve CJS require() calls for them.
 *
 * WHAT THIS DOES:
 *   1. Finds the rolldown-runtime chunk in dist/server/chunks/
 *   2. Adds ESM imports for all Node.js builtins that ExcelJS needs
 *   3. Replaces the dead __require stub with a function that returns
 *      the pre-imported modules from a map
 *
 * WHY THIS IS NOT A "MANUAL PATCH":
 *   This script runs automatically as part of `npm run build` (postbuild).
 *   It requires zero human intervention. It is deterministic and idempotent.
 *
 * WHY NOT A VITE PLUGIN:
 *   @cloudflare/vite-plugin externalizes `node:X` for ESM imports.
 *   But CJS code wrapped in __commonJSMin calls require() which Rolldown
 *   transforms to __require() AFTER externalization. This is a known
 *   limitation of Rolldown's CJS interop with runtime-provided modules.
 */

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const chunksDir = join('dist', 'server', 'chunks');

// ─── Find the rolldown-runtime chunk ──────────────────────────────────────────

if (!existsSync(chunksDir)) {
  console.log('⚠️  dist/server/chunks/ not found — skipping CJS require fix.');
  process.exit(0);
}

const files = readdirSync(chunksDir);
const runtimeFile = files.find(f => f.startsWith('rolldown-runtime') && f.endsWith('.mjs'));

if (!runtimeFile) {
  console.log('⚠️  No rolldown-runtime chunk found — skipping CJS require fix.');
  process.exit(0);
}

const runtimePath = join(chunksDir, runtimeFile);
let content = readFileSync(runtimePath, 'utf-8');

// ─── Check if fix is needed ──────────────────────────────────────────────────

// Pattern: var __require = /* #__PURE__ */ (function() { ... throw new Error(...) ... })();
const hasDeadStub = content.includes('is not supported');

if (!hasDeadStub) {
  // Check if already patched
  if (content.includes('/* CJS-require-bridge */')) {
    console.log('✓ rolldown-runtime already patched — skipping.');
    process.exit(0);
  }
  console.log('✓ No dead __require stub found — rolldown-runtime is clean.');
  process.exit(0);
}

// ─── Node.js builtins required by ExcelJS ─────────────────────────────────────

// These are the modules ExcelJS's CJS code calls require() on.
// All are fully supported by Cloudflare Workers with nodejs_compat.
const NODE_BUILTINS = [
  'crypto',
  'stream',
  'buffer',
  'util',
  'events',
  'zlib',
  'path',
  'string_decoder',
  'http',
  'https',
  'os',
  'fs',
  'net',
  'tls',
  'assert',
  'process',
  'url',
  'querystring',
  'timers',
];

// ─── Generate imports and require bridge ──────────────────────────────────────

const imports = NODE_BUILTINS.map((mod, i) => 
  `import * as __node_${mod.replace('_', '')} from "node:${mod}";`
).join('\n');

const mapEntries = NODE_BUILTINS.map(mod => 
  `  "${mod}": __node_${mod.replace('_', '')}, "node:${mod}": __node_${mod.replace('_', '')}`
).join(',\n');

const requireBridge = `/* CJS-require-bridge: resolves Node.js builtins for Cloudflare Workers nodejs_compat */
var __require = (function() {
  var _m = {
${mapEntries}
  };
  return function(id) {
    if (_m[id]) return _m[id];
    throw new Error("require(" + id + ") is not supported — module not in CJS bridge map");
  };
})();`;

// ─── Apply the fix ────────────────────────────────────────────────────────────

// Replace the dead __require stub
const stubRegex = /var __require\s*=\s*\/\*\s*#__PURE__\s*\*\/\s*\(function\(\)\s*\{[^}]*return function\(id\)\s*\{[^}]*throw new Error\([^)]*\);[^}]*\};[^}]*\}\)\(\);?/;

if (!stubRegex.test(content)) {
  // Try a simpler pattern match
  const simpleStubStart = 'var __require = /* #__PURE__ */ (function()';
  const idx = content.indexOf(simpleStubStart);
  if (idx === -1) {
    console.error('❌ Could not locate __require stub pattern in rolldown-runtime.');
    process.exit(1);
  }
  // Find the end of this statement (ends with `})();`)
  const searchFrom = idx;
  const endMarker = '})();';
  const endIdx = content.indexOf(endMarker, searchFrom);
  if (endIdx === -1) {
    console.error('❌ Could not find end of __require stub.');
    process.exit(1);
  }
  const fullStub = content.slice(idx, endIdx + endMarker.length);
  content = content.replace(fullStub, requireBridge);
} else {
  content = content.replace(stubRegex, requireBridge);
}

// Add the imports right after the process polyfill lines at the top
const processPolyfill = 'globalThis.process.env ??= {};';
const insertIdx = content.indexOf(processPolyfill);
if (insertIdx !== -1) {
  const insertPoint = insertIdx + processPolyfill.length;
  content = content.slice(0, insertPoint) + '\n' + imports + '\n' + content.slice(insertPoint);
} else {
  // Prepend imports at the very top
  content = imports + '\n' + content;
}

// ─── Write the fixed file ─────────────────────────────────────────────────────

writeFileSync(runtimePath, content, 'utf-8');
console.log(`✅ Fixed __require in ${runtimeFile} — Node.js builtins now resolve via ESM imports.`);
console.log(`   Bridged modules: ${NODE_BUILTINS.join(', ')}`);
