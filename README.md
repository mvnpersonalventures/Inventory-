# Home Inventory

AI-powered, mobile-first home inventory. Open the fridge, snap a few photos,
and the app recognizes every item — including label dates and quantities — so
you can keep an up-to-date inventory of every area of your home.

- **Frontend**: Next.js 15 App Router, TypeScript, Tailwind, PWA-installable
- **Auth & data**: Supabase (Postgres + Auth + Storage), Row-Level Security
- **AI**: Claude Sonnet 4.6 via the Anthropic SDK with vision + tool use
- **Family sharing**: invite household members via signed link

## Quick start

```bash
pnpm install
cp .env.example .env.local        # then fill in real values
pnpm dev
```

### Supabase setup

1. Create a Supabase project, copy the project URL + anon key + service-role key into `.env.local`.
2. Apply the schema:
   ```bash
   psql "$SUPABASE_DB_URL" -f supabase/migrations/0001_init.sql
   ```
3. Create a private Storage bucket named `scan-photos`. RLS policies on
   `storage.objects` are added by the migration above.

### Anthropic setup

1. Generate an API key, paste into `ANTHROPIC_API_KEY`.
2. Default model is `claude-sonnet-4-6`. Switch via `ANTHROPIC_MODEL`.
3. Set a monthly cap with `MONTHLY_SPEND_CAP_USD` (default $25). The app
   blocks scans once the cap is hit and clearly tells the user.

### Optional: rate limiting

Set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` to enforce
30 scans/hour per user. Without these, rate limiting is disabled (fine for
local dev).

## Verification

| Area | How to verify |
|---|---|
| Auth | Open `/sign-in`, send magic link, complete callback, land on `/onboarding` |
| Household | Create household; the 6 default areas appear automatically |
| Vision scan | `/scan/<area_id>` → take 4–6 photos → review screen → save |
| Family sharing | Settings → Household → Invite, accept on a second account |
| RLS | `pnpm audit:rls` (requires `SUPABASE_DB_URL`) |
| Bundle audit | `pnpm build && pnpm audit:bundle` — fails if a server secret leaked |
| Tests | `pnpm test` (Vitest) and `pnpm e2e` (Playwright) |

## Security & cost notes

- Service-role key is server-only; never prefix env vars with `NEXT_PUBLIC_`.
- All tables have RLS keyed on `household_id`. CI asserts `relrowsecurity` on every public table.
- Photos are downscaled to 1568px on-device before upload (huge token-cost reduction).
- Anthropic system prompt + tool schema are sent with `cache_control: ephemeral` for prompt-cache discounts.
- Per-household `usage_ledger` enforces a monthly USD cap so a runaway loop can't run up the bill.
- LLM responses are validated with Zod before any DB write — the model can't smuggle extra fields in.
