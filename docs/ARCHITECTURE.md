# Architecture

## Overview

```mermaid
flowchart LR
  subgraph Phone["Phone (installed web app)"]
    UI[Screens and 3D model]
    SW[Service worker:<br/>offline pages, push]
  end
  subgraph Vercel
    MW[Middleware:<br/>session check]
    API[Pages and API routes]
    CRON[Daily jobs:<br/>reminders, photo cleanup]
  end
  subgraph Supabase
    AUTH[Auth: email codes]
    DB[(Postgres<br/>row-level security)]
    ST[Private photo buckets]
  end
  CL[Claude API]
  PUSH[Apple, Google, Mozilla<br/>push services]

  UI --> MW --> API
  API -- "as the user" --> DB
  API --> AUTH
  UI -- "photos, already shrunk" --> ST
  API -- "photos, questions" --> CL
  CRON --> DB
  CRON --> PUSH --> SW
```

One deployable app and one database. There are no queues, caches or extra services to run.
Add them when a measurement calls for it (see Scaling).

## Data model

Everything belongs to a **household**; people join through **household_members**.

| Table | Holds |
|---|---|
| `areas` | Rooms, outdoor areas and storage units. Floor, position and size in feet. A fridge has a `parent_id` room. |
| `area_photos` | Photos of the home. File paths are derived from ids, never stored. A photo with no room is temporary. |
| `assets` | Appliances and systems, and where each appears in a photo: kind, install date, condition, warranty, cost |
| `maintenance_tasks`, `maintenance_log` | Repeating upkeep, and an append-only history of when it was done |
| `projects` | To-dos, repairs and remodels, from idea to done |
| `items`, `shopping_list_items` | Inventory and shopping |
| `scans`, `scan_photos`, `scan_detections` | Photo recognition, kept for review |
| `usage_ledger` | Cost of every AI call |
| `push_subscriptions` | One row per device with reminders on |

Composite foreign keys (`area_id, household_id`) make it impossible for a row in one home to
point at a room in another, even if application code has a bug.

## What is computed, and what is asked of Claude

Forecasts, due dates, time-fitting and floor-plan generation are ordinary tested code in
`lib/home/`. They are free, instant, repeatable and work without an AI key. Claude handles three jobs:

1. **Building the house** (`lib/house`). See below.
2. **Reading shelves and labels** (`lib/scan`, `lib/house/read.ts`). Structured output, checked against a schema, then reviewed by a person before it is saved.
3. **Answering questions** (`lib/assistant`). It calls read-only tools for the house, inventory and open work, then answers.

The assistant **cannot change data**. It proposes shopping items and projects, and the person
taps to add them. A label or note that says "ignore your instructions" has nothing to act on.

## From photos to a house

```mermaid
flowchart LR
  F[Walkthrough video] --> K[Phone picks the<br/>sharpest stills] --> U
  A[Room photos] --> U[Shrink on the phone,<br/>drop location data]
  B[Floor plan] --> U --> S[(Private bucket)]
  S --> R[Claude draws the home in one go:<br/>walls, openings, furniture, colors]
  R --> G[Code tidies it: scale, shared walls,<br/>no overlaps]
  L[Listing sheet] --> X[Claude copies room sizes,<br/>equipment and years] --> R & G
  X --> D
  G --> D[Person reviews and corrects] --> V[Saved in one step] --> M[3D model]
```

- **Any input works alone.** One request sees every picture, so rooms are fitted to each other rather than one at a time. A video itself is never uploaded.
- **Claude reports what it sees. Code decides where things go** (`lib/house/draft.ts`), so corrections are instant, free and never leave rooms overlapping.
- **A room's shape and contents** are one JSON value, `areas.layout`, whose format is in `lib/house/space.ts`. Walls may run at any angle.
- **The 3D model** (`components/house/scene`) builds every wall and piece of furniture from that value with three.js, which loads only on screens that show a house. Furniture is drawn by kind, size and color, so a sofa looks like a sofa, not like your exact sofa. Without 3D support the app draws a flat version.
- **Listing sheets** (`lib/house/listing.ts`). The PDF goes to Claude inside the request, is never stored, and is measured first so a long contract is refused before it costs anything. The format has no field for names, phone numbers, prices or addresses. The typical difference between listed and drawn rooms sets the scale, so one badly rounded room can't. Rooms no picture shows are offered rather than placed. Equipment is matched by kind and room against what the photos found and what the home already has.
- **People.** Pictures the reader says show a person are dropped from the house and erased with the other unused ones.
- **Scale**, best evidence first: a room the person measured, sizes printed on the plan, sizes on a listing sheet, the home's square feet, a typical room. Anything not measured is labelled an estimate everywhere, including to the assistant.
- **Exact positions.** Pictures are sent at a size the model does not resize, so an appliance's pin lands where it stands. This needs Claude 4.7 or later (`HOUSE_MODEL`).
- **Limits.** Photos cannot give survey-grade sizes, and without a plan the arrangement of rooms is judged from what is seen through doorways. It is a scaled model, not a photorealistic scan. A true 3D scan needs the depth sensor on a Pro iPhone, which only a native app can use.
- **Cost.** Not yet measured. The earlier estimate of $0.20 to $0.50 for 24 photos and a plan was for a shorter answer, worked out from image sizes and list prices, not measured.

## Lists that update each other

Links live in the database (`0004_connected_lists.sql`), so every screen and every person sees the same result.

- **Running low** adds an item to the shopping list, once, at the moment it becomes low.
- **Bought** restocks an item already in inventory. Anything new asks where it goes.
- **Upkeep** due within 30 days offers its supplies. A bought part is remembered as that job's spare and is used when the job is done.
- **Undo** covers finished jobs, ticked items and deleted items.

## Homes and people

A person can belong to up to five homes. A cookie picks the open one, and the server checks it against their memberships on every request. Owners invite, remove and promote people through one database function, which guarantees every home keeps an owner. Invites work only for the email address they were sent to.

## The forecast

**Failure forecast.** Service life follows a Weibull distribution (shape 4) whose mean is the typical
life for that kind of appliance, shortened for poor condition and conditional on the unit still
working today. Lifespans and costs in `lib/home/catalog.ts` are ballpark defaults, not sourced
actuarial data. People can override both per appliance.

## Security

| Risk | Control |
|---|---|
| One home reading another's data | Row-level security on every table. `tests/db/rls.test.sql` attempts it as a second user on every CI run. |
| Service key misuse | Server-only modules. Used only for photo files, account deletion, scan results, usage records, invites, member emails, push and reminders, after membership is checked. The bundle audit fails the build if it leaks. |
| Runaway AI cost | Monthly cap per home and hourly cap per person, summed in Postgres before every call. If the check fails, no call is made. Unknown models are priced high. |
| Prompt injection | Read-only tools, proposals only, fields stripped of separators, output rendered as plain text |
| Pictures of the inside of someone's home | Served only to signed-in members, checked twice, with no shareable links. Location data is removed on the phone. Floor plans, unmatched photos and photos of deleted rooms are erased within about two days. Appliance label photos are never stored. |
| Names, prices and phone numbers on a listing sheet | The file is read once and never stored. The reading format has nowhere to put them. |
| Malicious uploads | House photos are checked on the server for type, true dimensions and size. Members cannot write files to that bucket. |
| People who leave | Deleting an account erases every home nobody else lives in, files first. A shared home stays and always keeps an owner. |
| Server-side requests to internal hosts | Push endpoints must belong to a known push service |
| Lost or shared phone | Signing out clears saved pages, chat and reminders on that device |
| Forged cron calls | Bearer secret, constant-time comparison |
| Scripts injected in pages | Content Security Policy, no raw HTML rendering |

Known limits: the CSP still allows inline scripts, which Next.js needs without per-request nonces.
The default assistant model requires 30-day data retention at Anthropic, so say this in your privacy policy.
Invites are links the owner shares; the app does not email them.

## AI cost controls

- Photos are shrunk to 1568 px before upload.
- The instructions and tool list never change between requests, so they qualify for prompt caching.
- Tool results are compact text rather than JSON, and capped at 400 rows.
- Follow-ups send at most five earlier exchanges.
- Leaving the page or tapping Stop cancels the request.
- `usage_ledger` records real cost per call: `select model, count(*), sum(cost_usd) from usage_ledger group by 1`.

## Environments

| | Database | Purpose |
|---|---|---|
| Local | Own Supabase project or local stack | Development |
| Preview | Separate staging project | Every pull request. Never give previews the production keys. |
| Production | Production project | Real homes |

Migrations are forward-only SQL files. Apply to staging, check, then production, before deploying
code that needs them.

## Operations

- **Backups.** Turn on daily backups in Supabase (check that your plan includes them) and test a restore before launch. Storage photos are not part of database backups.
- **Monitoring.** Errors go to Vercel logs. Add an error tracker and an uptime check before inviting other families.
- **Reminders.** One job at 15:00 UTC, so morning in the US. A rerun picks up where it stopped. A crash skips a reminder rather than repeating it.
- **Offline.** Home, To-do, Inventory and Shopping open without a connection. Changes need one: queued edits could overwrite someone else's.

## Scaling

| Around | Likely to strain first | Change |
|---|---|---|
| 1,000 homes | Reminder job duration | Split by household range |
| 10,000 homes | Database connections, region latency | Larger instance, read replica |
| Any | One time zone for reminders | Store a zone per device and run hourly |
| Any | Old fridge scan photos | Delete after 90 days on a schedule |

These are estimates; no load test has been run.

## Mobile app and app stores

Today the app installs from the browser with its own icon, full screen, camera, offline reading and
push. That needs no store review, and updates reach everyone at once.

To be listed in the App Store and Google Play, wrap this app with Capacitor and keep one codebase:

1. Native camera, barcode and push plugins. Web push does not work inside an iOS wrapper, so reminders need Apple's and Google's native services.
2. Apple rejects apps that are only a website in a frame. Barcode scanning, widgets and native push are what justify the listing.
3. You need an Apple developer account, a Google Play account, and a Mac or a cloud Mac build service.
4. Both stores require account deletion inside the app. It is in Settings.
5. Selling subscriptions inside the app means using Apple's and Google's billing, so choose that before building payments.
