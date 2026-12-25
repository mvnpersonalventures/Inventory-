#!/usr/bin/env node
// Walks the Next.js client bundle (.next/static) and fails CI if any
// server-only secret has accidentally leaked into JS shipped to the browser.

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const BAD_PATTERNS = [
  /service_role/i,
  /SUPABASE_SERVICE_ROLE_KEY/,
  /sk-ant-[A-Za-z0-9_-]{8,}/,
  /VAPID_PRIVATE_KEY/,
  /CRON_SECRET/,
];

const ROOT = ".next/static";
if (!existsSync(ROOT)) {
  console.warn(`[audit-bundle] ${ROOT} not found — skipping. Run \`pnpm build\` first to enable this check.`);
  process.exit(0);
}

const failures = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (/\.(m?js|css|json)$/.test(entry)) {
      const text = readFileSync(p, "utf8");
      for (const re of BAD_PATTERNS) {
        if (re.test(text)) failures.push({ file: p, pattern: re.toString() });
      }
    }
  }
}
walk(ROOT);

if (failures.length) {
  console.error("[audit-bundle] LEAKED SECRETS FOUND IN CLIENT BUNDLE:");
  for (const f of failures) console.error(`  ${f.file} matches ${f.pattern}`);
  process.exit(1);
}
console.log("[audit-bundle] OK — no server secrets in client bundle.");
