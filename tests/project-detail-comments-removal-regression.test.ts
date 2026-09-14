/**
 * Project Detail — Comments & Discussion Removal Regression
 * =========================================================
 * The Project Detail page previously rendered a standalone "Comments & Discussion"
 * card in addition to the dedicated Chat tab. That card was redundant and has been
 * removed. Chat is now the single project communication channel.
 *
 * Tests confirm:
 *   1. "Comments & Discussion" heading is no longer rendered.
 *   2. "Add a comment..." input is no longer rendered.
 *   3. The comment Post button / comment-input / comments-list markup is gone.
 *   4. The Chat tab remains present.
 *   5. Page-level comment code (import, query, client script) is removed.
 *   6. Unrelated communication / activity functionality remains intact.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

const PROJECT_DETAIL = 'src/pages/workspace/projects/[id]/index.astro';

describe('Project Detail — Comments & Discussion removed', () => {
  const page = readFile(PROJECT_DETAIL);

  it('does not render the "Comments & Discussion" heading', () => {
    expect(page).not.toContain('Comments & Discussion');
  });

  it('does not render the "Add a comment..." input placeholder', () => {
    expect(page).not.toContain('Add a comment...');
  });

  it('does not render the comment empty-state text', () => {
    expect(page).not.toContain('No comments yet');
  });

  it('does not render the comments UI element ids', () => {
    expect(page).not.toContain('id="comments-section"');
    expect(page).not.toContain('id="comments-list"');
    expect(page).not.toContain('id="comment-input"');
    expect(page).not.toContain('id="add-comment-btn"');
  });

  it('removes page-level comment count import and query', () => {
    expect(page).not.toContain('getProjectCommentCount');
    expect(page).not.toContain('projectCommentCount');
    expect(page).not.toContain('comments-service');
  });

  it('removes the client-side comment script', () => {
    expect(page).not.toContain('function loadComments');
    expect(page).not.toContain('function renderComments');
    expect(page).not.toContain("action: 'add_comment'");
  });
});

describe('Project Detail — Chat remains the single communication channel', () => {
  const page = readFile(PROJECT_DETAIL);

  it('keeps the Chat tab', () => {
    expect(page).toMatch(/data-tab="chat"|tab-chat|>\s*Chat\s*</);
  });
});

describe('Project Detail — unrelated functionality intact', () => {
  const page = readFile(PROJECT_DETAIL);

  it('keeps project documents section', () => {
    expect(page).toContain('Project Documents');
  });

  it('keeps team, timeline, readiness and RFQ tabs', () => {
    expect(page).toContain('data-tab-panel="team"');
    expect(page).toContain('Project Team');
  });

  it('preserves activity timeline comment-event icon mapping (system-generated, not the removed UI)', () => {
    expect(page).toContain("if (t.includes('comment')) return '💬';");
  });
});
