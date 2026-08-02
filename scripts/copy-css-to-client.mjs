/**
 * Post-build script: Copy CSS from dist/server/_astro/ to dist/client/_astro/
 * 
 * The Astro Cloudflare adapter (v14+) generates CSS in dist/server/_astro/ for SSR pages.
 * However, Cloudflare Workers' ASSETS binding serves static files from dist/client/.
 * When the browser requests /_astro/global.*.css (referenced in SSR HTML), it must be
 * available in dist/client/_astro/ for the ASSETS binding to serve it.
 * 
 * Without this, all Tailwind/CSS is missing in production → unstyled pages.
 */

import { readdirSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const serverAstro = join('dist', 'server', '_astro');
const clientAstro = join('dist', 'client', '_astro');

if (!existsSync(serverAstro)) {
  console.log('⚠️  dist/server/_astro/ not found — skipping CSS copy.');
  process.exit(0);
}

if (!existsSync(clientAstro)) {
  mkdirSync(clientAstro, { recursive: true });
}

const cssFiles = readdirSync(serverAstro).filter(f => f.endsWith('.css'));

if (cssFiles.length === 0) {
  console.log('⚠️  No CSS files found in dist/server/_astro/ — skipping.');
  process.exit(0);
}

let copied = 0;
for (const file of cssFiles) {
  const src = join(serverAstro, file);
  const dest = join(clientAstro, file);
  if (!existsSync(dest)) {
    copyFileSync(src, dest);
    copied++;
    console.log(`✓ Copied ${file} → dist/client/_astro/`);
  } else {
    console.log(`• ${file} already exists in dist/client/_astro/`);
  }
}

console.log(`\n✅ Post-build CSS copy complete. ${copied} file(s) copied.`);
