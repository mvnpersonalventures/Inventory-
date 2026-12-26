# Browser journeys

Whole-app checks that act like people: `everyday` (setup, lists, Ask, offline, reminders), `photos`
(building the house from photos, a plan and a video, then the 3D model), `listing` (a listing sheet alone, with photos, and on an existing home) and `whatif` (the situations in `docs/WHAT-IFS.md`).

They run the real app, Postgres and PostgREST. Sign-in, file storage and Claude are stand-ins
(`stub-server.mjs`), so **they say nothing about how well Claude reads real photos.**

Needs a throwaway Postgres on port 5544 (socket in `/var/run/postgresql`), a PostgREST binary, and
Playwright and ffmpeg (to make the test video). The database named `app` is dropped and recreated.

```bash
S=/tmp/journeys POSTGREST=/path/to/postgrest bash tests/journeys/all.sh
```
