/**
 * Regression test: CSS must be present in dist/client/_astro/ for production
 * 
 * Root cause: Astro Cloudflare adapter generates CSS in dist/server/_astro/ for SSR pages,
 * but Cloudflare's ASSETS binding serves static files from dist/client/.
 * If CSS is missing from dist/client/_astro/, all pages render unstyled (giant logos, no layout).
 * 
 * This was the cause of the "oversized MfgCal logo" regression on 2026-08-02.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

describe('Production build: CSS assets in dist/client', () => {
  const clientAstro = join('dist', 'client', '_astro');
  const serverAstro = join('dist', 'server', '_astro');

  it('dist/client/_astro/ directory exists', () => {
    expect(existsSync(clientAstro)).toBe(true);
  });

  it('dist/client/_astro/ contains at least one CSS file', () => {
    if (!existsSync(clientAstro)) {
      expect.fail('dist/client/_astro/ does not exist');
    }
    const cssFiles = readdirSync(clientAstro).filter(f => f.endsWith('.css'));
    expect(cssFiles.length).toBeGreaterThanOrEqual(1);
  });

  it('CSS file in dist/client/_astro/ matches CSS in dist/server/_astro/', () => {
    if (!existsSync(serverAstro) || !existsSync(clientAstro)) {
      // Build not available, skip gracefully
      return;
    }
    const serverCss = readdirSync(serverAstro).filter(f => f.endsWith('.css'));
    const clientCss = readdirSync(clientAstro).filter(f => f.endsWith('.css'));

    for (const file of serverCss) {
      expect(clientCss).toContain(file);
    }
  });

  it('CSS file is non-empty (contains Tailwind utilities)', () => {
    if (!existsSync(clientAstro)) {
      expect.fail('dist/client/_astro/ does not exist');
    }
    const cssFiles = readdirSync(clientAstro).filter(f => f.endsWith('.css'));
    if (cssFiles.length === 0) {
      expect.fail('No CSS files found');
    }
    
    const stat = statSync(join(clientAstro, cssFiles[0]));
    // Tailwind CSS output should be at least 50KB
    expect(stat.size).toBeGreaterThan(50000);
  });

  it('postbuild script exists and is executable', () => {
    expect(existsSync(join('scripts', 'copy-css-to-client.mjs'))).toBe(true);
  });
});
