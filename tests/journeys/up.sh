set -e; S=${S:?set S to a scratch folder}; cd "$(git rev-parse --show-toplevel)"
fuser -k 5545/tcp 5546/tcp 3000/tcp 2>/dev/null || true; sleep 1
P="psql -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5544 -U postgres"
$P -qc "drop database if exists app with (force)" -c "create database app"
$P -d app -q -f tests/db/00_supabase_stub.sql >/dev/null
for f in supabase/migrations/*.sql; do $P -d app -q -f $f >/dev/null; done
$P -d app -qc "insert into auth.users values ('00000000-0000-4000-8000-00000000000c','c@test.dev'),('00000000-0000-4000-8000-00000000000d','d@test.dev'),('00000000-0000-4000-8000-00000000000e','e@test.dev'),('00000000-0000-4000-8000-00000000000f','f@test.dev'),('00000000-0000-4000-8000-000000000010','g@test.dev'),('00000000-0000-4000-8000-000000000011','h@test.dev')"
$P -d app -qc "alter role authenticator login password 'x'"
SECRET=test-secret-test-secret-test-secret-1234
cat > $S/pgrst.conf <<C
db-uri = "postgres://authenticator:x@127.0.0.1:5544/app"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-port = 5545
C
nohup ${POSTGREST:-$S/dl/postgrest} $S/pgrst.conf > $S/pgrst.log 2>&1 &
export LOG=$S/claude.log; : > $LOG
nohup node tests/journeys/stub-server.mjs > $S/stub.log 2>&1 &
tok(){ node -e "import('$S/jwt.mjs').then(m=>console.log(m.jwt({role:'$1'})))"; }
sed -n '/^import/p;/^export const SECRET/p;/^const b64/p;/^export const jwt/p' tests/journeys/stub-server.mjs > $S/jwt.mjs
npx web-push generate-vapid-keys --json > $S/vapid.json 2>/dev/null || node -e "console.log(JSON.stringify(require('web-push').generateVAPIDKeys()))" > $S/vapid.json
cat > $S/env <<C
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:5546 NEXT_PUBLIC_SUPABASE_ANON_KEY=$(tok anon) SUPABASE_SERVICE_ROLE_KEY=$(tok service_role)
export NEXT_PUBLIC_APP_URL=http://localhost:3000 ANTHROPIC_API_KEY=stub ANTHROPIC_BASE_URL=http://localhost:5546 CRON_SECRET=cron-secret SHOW_SETUP_CHECK=1 NEXT_PUBLIC_SUPPORT_EMAIL=help@test.dev VAPID_SUBJECT=mailto:t@test.dev
export NEXT_PUBLIC_VAPID_PUBLIC_KEY=$(node -p "require('$S/vapid.json').publicKey") VAPID_PRIVATE_KEY=$(node -p "require('$S/vapid.json').privateKey")
C
. $S/env; pnpm build 2>&1 | tail -45
nohup pnpm start > $S/next.log 2>&1 &
sleep 3; curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000/; curl -s localhost:3000/api/items -XPOST; cat $S/pgrst.log | tail -3
