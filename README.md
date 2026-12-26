# Whole Home

Film a walkthrough, photograph your rooms or add a floor plan or listing sheet, and get a 3D model of your
house to scale, with the furniture and appliances already in it. On top of that: when each one will
likely fail, upkeep and projects, and an inventory of the fridge, pantry and everything else.
The lists update each other. Ask questions in plain words and get answers from your own records.

- **What it does and what comes next:** [docs/PLAN.md](docs/PLAN.md)
- **How it is built, secured and run:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

Next.js 15, React 19, TypeScript, Tailwind, Supabase (Postgres, Auth, Storage), Claude, Vercel.

## Go live

1. **Supabase.** Create a project. Run the files in `supabase/migrations/` in order, in the
   SQL editor or with `supabase db push`. They also create the two private photo buckets.
2. **Sign-in email.** In Supabase, open Authentication, then Email Templates, and edit both
   *Magic Link* and *Confirm signup* so the body includes `{{ .Token }}`. The app asks for that
   code. Without it nobody can sign in to the installed iPhone app. Under URL Configuration,
   add `https://YOUR-DOMAIN/auth/callback` to the redirect URLs. Set up custom SMTP before
   inviting people, because the built-in sender allows only a few emails an hour.
3. **Claude.** Create an API key at platform.claude.com.
4. **Vercel.** Import the repo and add the variables from `.env.example`. Generate the push
   keys with `npx web-push generate-vapid-keys`. `vercel.json` schedules the daily reminder and photo cleanup.
5. **Check.** Set `SHOW_SETUP_CHECK=1`, deploy, sign in and open Settings, then Setup check. It tests
   the database, photo storage, Claude and reminders, and says what to fix. Remove it before launch.
6. **Phone.** Open the site. On iPhone: Share, then Add to Home Screen. On Android: Install app.
   Turn on Reminders in Settings.

## Develop

```bash
pnpm install
cp .env.example .env.local   # fill in
pnpm dev
```

| Check | Command |
|---|---|
| Types and lint | `pnpm typecheck && pnpm lint` |
| Unit tests | `pnpm test` |
| Migrations and access rules | `DATABASE_URL=postgres://…/empty_db pnpm test:db` |
| Browser smoke test | `pnpm build && pnpm e2e --project=pixel-8` |
| No secrets in browser code | `pnpm build && pnpm audit:bundle` |

CI runs all of these plus a dependency audit and a secret scan. Never point `test:db` at a real
database: it installs a stand-in for Supabase's auth schema.
