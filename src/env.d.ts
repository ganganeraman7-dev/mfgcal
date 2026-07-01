/// <reference path="../.astro/types.d.ts" />

// Cloudflare Workers runtime types — imported as scoped aliases rather than a
// global `/// <reference types="@cloudflare/workers-types" />`. The global
// reference merges Workers' `Element`/`Event`/`Blob`/... interfaces into the
// DOM lib, which breaks type-checking of client-side `<script>` blocks. Using
// `import(...)` type queries pulls in only the server bindings we need.
type D1Database = import('@cloudflare/workers-types').D1Database;
type D1PreparedStatement = import('@cloudflare/workers-types').D1PreparedStatement;
type R2Bucket = import('@cloudflare/workers-types').R2Bucket;
type ExecutionContext = import('@cloudflare/workers-types').ExecutionContext;
type ScheduledController = import('@cloudflare/workers-types').ScheduledController;
type ExportedHandler<Env = unknown> = import('@cloudflare/workers-types').ExportedHandler<Env>;

interface User {
  id: string;
  email: string;
  name: string;
  company: string | null;
  company_id: string | null;
  department: string | null;
  created_at: string;
  role: import('./lib/rbac').Role;
  access_type: import('./lib/rbac').AccessType | null;
}

interface Session {
  id: string;
  user_id: string;
  expires_at: string;
}

declare namespace App {
  interface Locals {
    runtime: {
      env: {
        DB: D1Database;
        STORAGE: R2Bucket;
        BREVO_API_KEY: string;
        SUPABASE_URL: string;
        SUPABASE_ANON_KEY: string;
      };
    };
    user?: User;
    session?: Session;
    can?: (resource: import('./lib/rbac').Resource, permission: import('./lib/rbac').Permission) => boolean;
  }
}
