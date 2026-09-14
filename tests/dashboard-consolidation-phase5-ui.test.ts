/**
 * Phase 5 — Dashboard Consolidation UI wiring tests
 * =================================================
 * File-source assertions (same style as my-work-ui.test.ts) confirming that the
 * generic My Work workspace SHELL wires the three additive compositions and their
 * endpoints, and that the additive compositions never disturbed the existing
 * Executor "My Work" list or the Phase 4 Project Driver composition.
 *
 * Also verifies the three composition API endpoints exist, resolve identity from
 * the session (locals.user) — never client-supplied — and are read-only (GET).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(rel: string): string {
  return readFileSync(resolve(__dirname, '..', rel), 'utf-8');
}

const MY_WORK = 'src/pages/workspace/my-work/index.astro';
const COMM_API = 'src/pages/workspace/api/my-work-commercial.ts';
const MGMT_API = 'src/pages/workspace/api/my-work-management.ts';
const REV_API = 'src/pages/workspace/api/my-work-reviewer.ts';

describe('Phase 5 — My Work shell wires the three compositions', () => {
  const src = readFile(MY_WORK);

  it('renders the management composition section + fetches its endpoint', () => {
    expect(src).toContain('id="mw-mgmt-section"');
    expect(src).toContain('/workspace/api/my-work-management');
  });
  it('renders the commercial composition section + fetches its endpoint', () => {
    expect(src).toContain('id="mw-comm-section"');
    expect(src).toContain('/workspace/api/my-work-commercial');
  });
  it('does NOT render the reviewer composition in My Work (removed — RFQ portfolio ≠ personal action)', () => {
    // My Review Work / Technical RFQ Overview / Department Review Status were
    // RFQ portfolio/dashboard metrics and have been removed from My Work.
    expect(src).not.toContain('id="mw-rev-section"');
    expect(src).not.toContain("fetch('/workspace/api/my-work-reviewer')");
    expect(src).not.toContain('My Review Work');
    expect(src).not.toContain('Technical RFQ Overview');
    expect(src).not.toContain('Department Review Status');
    expect(src).not.toContain('loadReviewer');
  });

  it('each RETAINED composition section is hidden by default (dynamic, shown only when applicable)', () => {
    expect(src).toMatch(/id="mw-mgmt-section"[^>]*class="hidden/);
    expect(src).toMatch(/id="mw-comm-section"[^>]*class="hidden/);
  });

  it('preserves the existing Executor "My Work" list and Project Driver composition', () => {
    // Executor authoritative list + its API (unchanged, Phase 10.4)
    expect(src).toContain('id="mw-needs-action"');
    expect(src).toContain("const API_URL = '/workspace/api/my-work'");
    // Project Driver composition (unchanged, Phase 4)
    expect(src).toContain('id="mw-driver-section"');
    expect(src).toContain('/workspace/api/my-work-driver');
  });

  it('only shows a RETAINED composition when the API reports is_* true', () => {
    expect(src).toContain('is_management');
    expect(src).toContain('is_commercial');
    // is_reviewer is no longer consumed by My Work (reviewer composition removed).
    expect(src).not.toContain('is_reviewer');
  });
});

describe('Phase 5 — composition API endpoints exist and are session-scoped, read-only', () => {
  for (const [label, path] of [['commercial', COMM_API], ['management', MGMT_API], ['reviewer', REV_API]] as const) {
    it(`${label} endpoint exists`, () => {
      expect(existsSync(resolve(__dirname, '..', path))).toBe(true);
    });
    it(`${label} endpoint resolves identity from the session (locals.user), not the client`, () => {
      const s = readFile(path);
      expect(s).toContain('locals.user');
      // No POST/PUT/DELETE handler — read-only GET composition
      expect(s).toContain('export const GET');
      expect(s).not.toContain('export const POST');
      expect(s).not.toContain('export const PUT');
      expect(s).not.toContain('export const DELETE');
    });
    it(`${label} endpoint enforces auth (401) + workspace membership (403)`, () => {
      const s = readFile(path);
      expect(s).toContain('UNAUTHORIZED');
      expect(s).toContain('401');
      expect(s).toContain('403');
    });
  }
});
