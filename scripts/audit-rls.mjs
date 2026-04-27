#!/usr/bin/env node
// Connects to your Supabase Postgres via SUPABASE_DB_URL and asserts that
// every table in the public schema has Row-Level Security enabled. Run this
// in CI after migrations are applied.

import postgres from "postgres";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.warn("[audit-rls] SUPABASE_DB_URL not set — skipping.");
  process.exit(0);
}

const sql = postgres(url, { ssl: "require" });
try {
  const rows = await sql/*sql*/`
    select c.relname as table_name, c.relrowsecurity as rls_on
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by table_name
  `;
  const offenders = rows.filter((r) => !r.rls_on);
  if (offenders.length) {
    console.error("[audit-rls] RLS DISABLED on the following tables:");
    for (const r of offenders) console.error(`  - ${r.table_name}`);
    process.exit(1);
  }
  console.log(`[audit-rls] OK — RLS enabled on all ${rows.length} public tables.`);
} finally {
  await sql.end();
}
