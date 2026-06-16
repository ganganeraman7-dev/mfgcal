/// <reference path="../.astro/types.d.ts" />

interface User {
  id: string;
  email: string;
  name: string;
  company: string | null;
  created_at: string;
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
  }
}
