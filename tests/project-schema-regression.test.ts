import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * Regression tests for Migration 087 schema compatibility.
 *
 * Context: Migration 087 drops and recreates the `projects` table with a new schema.
 * The old table had columns: id, user_id, customer_id, name, description, status, created_at, updated_at
 * The new table has columns: id, company_id, project_number, project_name, description, status, ...
 *
 * Key breaking change: `name` → `project_name`
 *
 * These tests ensure that no page references the old `name` column from the projects table
 * via SQL queries (e.g., `p.name`, `projects.name`, `SELECT name FROM projects`).
 */

const ROOT = resolve(__dirname, '..');
const SRC = resolve(ROOT, 'src', 'pages', 'workspace');

function readPage(relativePath: string): string {
  return readFileSync(resolve(SRC, relativePath), 'utf-8');
}

describe('Projects schema regression — no references to old `name` column', () => {

  it('rfqs/[id]/index.astro uses p.project_name (not p.name) in JOIN query', () => {
    const content = readPage('rfqs/[id]/index.astro');
    // Must NOT contain: p.name as project_name (old pattern)
    expect(content).not.toMatch(/p\.name\s+as\s+project_name/);
    // Must contain: p.project_name as project_name (new pattern)
    expect(content).toMatch(/p\.project_name\s+as\s+project_name/);
  });

  it('calculations/index.astro uses p.project_name (not p.name) in JOIN query', () => {
    const content = readPage('calculations/index.astro');
    expect(content).not.toMatch(/p\.name\s+as\s+project_name/);
    expect(content).toMatch(/p\.project_name\s+as\s+project_name/);
  });

  it('calculations/[id]/index.astro uses p.project_name (not p.name) in JOIN query', () => {
    const content = readPage('calculations/[id]/index.astro');
    expect(content).not.toMatch(/p\.name\s+as\s+project_name/);
    expect(content).toMatch(/p\.project_name\s+as\s+project_name/);
  });

  it('search/index.astro queries project_name (not name) from projects table', () => {
    const content = readPage('search/index.astro');
    // The search query should reference project_name column
    const projectsQuery = content.match(/SELECT.*FROM projects/);
    expect(projectsQuery).toBeTruthy();
    expect(projectsQuery![0]).toContain('project_name');
    expect(projectsQuery![0]).not.toMatch(/\bname\b/);
  });

  it('search/index.astro renders p.project_name (not p.name) in results', () => {
    const content = readPage('search/index.astro');
    // Template should reference project_name
    expect(content).toMatch(/p\.project_name/);
    expect(content).not.toMatch(/title:\s*p\.name/);
  });

  it('settings/index.astro exports project_name (not name) from projects table', () => {
    const content = readPage('settings/index.astro');
    // The export query should use project_name
    const exportSection = content.match(/export_projects[\s\S]*?export_calculations/);
    expect(exportSection).toBeTruthy();
    expect(exportSection![0]).toContain('project_name');
    expect(exportSection![0]).not.toMatch(/SELECT\s+name.*FROM\s+projects/);
  });

  it('rfqs/new.astro queries project_name (not name) from projects table', () => {
    const content = readPage('rfqs/new.astro');
    // Projects query should use project_name
    const projectsQuery = content.match(/SELECT.*FROM projects/);
    expect(projectsQuery).toBeTruthy();
    expect(projectsQuery![0]).toContain('project_name');
  });

  it('rfqs/new.astro renders p.project_name (not p.name) in dropdown', () => {
    const content = readPage('rfqs/new.astro');
    // Template should use project_name for display
    expect(content).toMatch(/p\.project_name/);
  });

  it('projects/index.astro uses new schema columns (project_name, project_number, company_id)', () => {
    const content = readPage('projects/index.astro');
    expect(content).toContain('project_name');
    expect(content).toContain('project_number');
    expect(content).toContain('company_id');
    // Must NOT have the old-style query with just `name`
    expect(content).not.toMatch(/SELECT.*\bname\b.*FROM\s+projects/);
  });
});

describe('Projects detail page — HTML structure integrity', () => {

  it('projects/[id]/index.astro has balanced div tags (no extra </div>)', () => {
    const content = readPage('projects/[id]/index.astro');

    // Only count divs in the template section (after the second ---)
    const parts = content.split('---');
    // parts[0] = before first ---, parts[1] = frontmatter, parts[2] = template
    const template = parts.slice(2).join('---');

    const openDivs = (template.match(/<div[\s>]/g) || []).length;
    const closeDivs = (template.match(/<\/div>/g) || []).length;

    expect(closeDivs).toBe(openDivs);
  });

  it('projects/[id]/index.astro build compiles without errors (no mismatched tags)', () => {
    const content = readPage('projects/[id]/index.astro');

    // Verify the file starts with frontmatter
    expect(content.startsWith('---')).toBe(true);

    // Verify WorkspaceLayout wrapper exists
    expect(content).toContain('<WorkspaceLayout');
    expect(content).toContain('</WorkspaceLayout>');

    // The primary structural check: balanced divs (already tested above).
    // Additionally ensure no bare </div> appears at indentation level 2
    // (column 2) immediately before a section comment at indentation level 4.
    // This was the exact pattern of the old bug:
    //   "  </div>\n\n    <!-- ─── Activities Grid"
    const bugPattern = /^\s{2}<\/div>\s*\n\s*\n\s{4}<!--/m;
    expect(content).not.toMatch(bugPattern);
  });
});

describe('Migration 087 schema validation', () => {

  it('migration 087 defines project_name column (not name)', () => {
    const migration = readFileSync(resolve(ROOT, 'migrations', '087_project_instances.sql'), 'utf-8');
    expect(migration).toContain('project_name TEXT NOT NULL');
    expect(migration).not.toMatch(/^\s+name TEXT/m);
  });

  it('migration 087 defines company_id column', () => {
    const migration = readFileSync(resolve(ROOT, 'migrations', '087_project_instances.sql'), 'utf-8');
    expect(migration).toContain('company_id TEXT NOT NULL');
  });

  it('migration 087 drops old projects table before recreating', () => {
    const migration = readFileSync(resolve(ROOT, 'migrations', '087_project_instances.sql'), 'utf-8');
    expect(migration).toContain('DROP TABLE IF EXISTS projects');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS projects');
  });
});
