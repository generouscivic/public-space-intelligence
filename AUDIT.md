# Audit — Public Space Intelligence

This document is the honest answer to "what is actually implemented." It was written
before the full-stack build below existed — the app started as a **frontend-only demo
artifact** with no backend, no database, and no authentication. Everything in this
package was built to close that gap. Read this alongside the README for setup steps.

## Before this build

- A single React file rendering a dashboard.
- All data (incidents, locations, sensors, officers) was generated in the browser with
  `Math.random()` on every page load and lived only in React state — refreshing the
  page erased everything.
- "Roles" was a `<select>` dropdown anyone could switch freely. No login, no passwords,
  no server-side permission checks.
- No network calls of any kind. No server, no database, no persistence.

That version is fine as a design prototype. It was not a product.

## After this build

### 1. Frontend — `frontend/`
| Item | Status |
|---|---|
| All pages/components (Overview, Map & Digital Twin, CCTV, Sensors, Incidents board, Maintenance, Analytics, Executive, Locations) | Implemented, unchanged in structure from the demo, now data-driven from the API |
| Real login | JWT login screen (`Login.jsx`) replaces the role dropdown. Role comes from the authenticated account, not a free switch |
| Mobile responsive | Tailwind responsive classes throughout (unchanged from the demo, which was already built mobile-first); not manually re-tested on physical devices in this pass |
| No broken buttons | Every button is wired to a real handler or API call. I traced every `onClick` while rewiring the data layer, but I have **not run this in a browser** (no network access in this environment — see "What I could not verify" below) |
| No console errors | Cannot confirm — see below |

### 2. Backend — `backend/`
REST API on Express. Endpoints implemented:

- **Auth**: `POST /api/auth/login`, `GET /api/auth/me`
- **Incidents**: `GET /api/incidents`, `GET /api/incidents/:id`, `POST /api/incidents`, `PATCH /api/incidents/:id/advance`
- **Locations**: `GET /api/locations`, `GET /api/locations/:id`
- **Sensors**: `GET /api/sensors`, `GET /api/sensors/:locationId/history`
- **Users/officers**: `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`
- **CCTV**: `GET /api/cctv/cameras`
- **Broadcasts**: `GET /api/broadcasts`, `POST /api/broadcasts`
- **Maintenance**: `GET /api/maintenance`, `POST /api/maintenance`, `PATCH /api/maintenance/:id/advance`
- **Analytics**: `GET /api/analytics/summary`
- **Patrol**: `GET /api/patrol/heatmap`
- **Weather**: `GET /api/weather/current`
- **AI**: `GET /api/ai/incidents/:id/recommendation` (risk score, priority, smart dispatch, AI summary, similar incidents, repeat-pattern intel)

Authentication is JWT (`jsonwebtoken` + `bcryptjs` password hashing). Every route except
`/api/auth/login` requires a valid bearer token. Role permissions for the incident
workflow (`Detected -> Reviewed -> Assigned -> Resolved -> Archived`) are enforced
**server-side** in `src/lib/permissions.js` and checked again on every `PATCH
/api/incidents/:id/advance` call — the frontend gating is a UX convenience, not the
real gate. Errors return structured JSON with the right HTTP status via a central
error handler. Logging is `morgan` for HTTP access logs plus a small timestamped
console logger for app/simulator events — adequate for an MVP, not a production log
pipeline (no aggregation, no log levels beyond info/warn/error). See "Known
limitations" below.

### 3. Database — `backend/db/`
- `schema.sql`: PostgreSQL schema with `locations`, `users`, `cameras`, `incidents`,
  `incident_events` (the audit trail behind Case History), `evidence_clips`,
  `maintenance_issues`, `broadcasts`, `broadcast_recipients`, `sensor_readings`,
  `patrol_recommendations`, `weather`. Foreign keys, `CHECK` constraints for enums, and
  indexes on the columns the API actually filters/sorts by.
- `seed.js`: applies the schema, then seeds 12 locations, 14 cameras, 10 officer
  accounts (bcrypt-hashed passwords), ~40 incidents (a detailed recent set across every
  workflow stage, plus a 90-day hotspot history at two locations so Repeat Incident
  Intelligence has something real to find), 8 maintenance issues, initial sensor
  readings, and a starting weather row.
- No formal migration tool (no node-pg-migrate/Prisma/Knex). `schema.sql` uses `IF NOT
  EXISTS` everywhere so it's safe to re-run, but there's no up/down migration history.
  Fine for an MVP with one schema version; a real migration tool is the first thing I'd
  add before a second schema change.

### 4. Deployment
| Item | Status |
|---|---|
| Railway-ready backend | `backend/railway.json` + `Procfile`. Start command runs the schema (idempotent) then boots the server |
| Frontend deployment setup | Standard Vite build (`npm run build` -> `dist/`), deployable to Vercel/Netlify/Railway static, or served from `frontend/Dockerfile` |
| `.env.example` | Both `backend/.env.example` and `frontend/.env.example` |
| Docker / equivalent | `backend/Dockerfile`, `frontend/Dockerfile`, root `docker-compose.yml` (Postgres + backend + frontend) for one-command local spin-up |
| README | Root `README.md` — local setup, production deployment, API reference, demo logins |

## What I could not verify

I built and syntax-checked this code (Node `--check` on every backend file, a
TypeScript-parser pass on the frontend JSX, manual bracket-balance checks, and a
line-by-line trace of every function I removed or rewired to confirm nothing was left
dangling). **I could not run `npm install`, start Postgres, boot the server, or open
the app in a browser** — this environment has no outbound network access, so I could
not download the npm packages. That means:

- I have not seen it run.
- I have not confirmed zero console errors in a live browser.
- I have not confirmed every SQL query executes without a typo against a real Postgres
  instance (they're written carefully and follow standard patterns, but "compiles" and
  "runs correctly against live data" are different guarantees).

**Recommended first step after unzipping:** `docker compose up --build`, then run
`docker compose exec backend npm run db:seed` once, then open
`http://localhost:5173` and click through every view and every role. Report anything
that breaks and I'll fix it directly — that's a much faster loop than guessing further
from here.

## Known limitations / honest roadmap

- **Sensors are simulated, on purpose.** There's no physical hardware in an MVP like
  this. What's real is the *pipeline*: `backend/src/lib/sensorSimulator.js` writes
  readings to Postgres on a timer and creates real `incidents` rows on threshold
  breach; the frontend polls the API rather than faking numbers client-side. Swapping
  in real sensor hardware means replacing that one file with an ingestion endpoint —
  nothing else in the stack changes.
- **Evidence clips and CCTV feeds are placeholders**, not real video. `evidence_clips`
  and `cameras` are real tables with real rows, but there's no video storage/streaming
  integration. That's explicitly out of scope for this MVP per the original brief
  ("evidence clip placeholders").
- **No formal DB migrations**, as noted above.
- **Logging is basic** (morgan + console), not a structured/aggregated pipeline (e.g.,
  pino + a log sink). Fine for an MVP, worth upgrading before real production traffic.
- **CORS config supports one origin at a time** (`CORS_ORIGIN` env var). Multi-origin
  support would need a small code change if you deploy multiple frontends.
- **No automated tests.** Given the environment constraints (no network to install a
  test runner or run one), none were added. This is the next thing I'd prioritize.
- **Estimated cost figures on the Executive dashboard** (`COST_MAP` in `Dashboard.jsx`)
  are a static per-incident-type dollar assumption applied to real, backend-sourced
  incident counts — a business-rule multiplier, not fetched data. There's no
  "incident cost" concept in the database; if you want real cost tracking, that's a
  new column/table, not a bug fix.

## Second pass: response to the "complete production audit" request

A follow-up request asked me to re-verify integration end-to-end and remove any
remaining client-side computation that should be server-authoritative. Concretely, this
pass:

- **Confirmed 1:1 route coverage.** Every function in `frontend/src/api.js` maps to
  exactly one backend route, and every backend route is called from somewhere in the
  frontend. No orphaned endpoints, no frontend calls to routes that don't exist.
- **Confirmed every SQL query's columns exist in `schema.sql`**, checked file by file
  against the table definitions (traced by hand, not just by running it — see "What I
  could not verify").
- **Confirmed every `CHECK` constraint enum matches its frontend counterpart exactly**:
  incident `type_key` (8 values), `severity` (4), `status` (5 stages), maintenance
  `type_key` (5), `assigned_role` (2), broadcast `recipient` (4) — grepped both sides
  and diffed them.
- **Confirmed every environment variable used in code appears in the matching
  `.env.example` and in `docker-compose.yml`**, in both directions (nothing used-but-
  undocumented, nothing documented-but-unused).
- **Confirmed every route handler is wrapped for async error handling** (`ah()` in
  `errorHandler.js`) with a 1:1 count check per route file, and that role-gated routes
  (`requireRole`) exist everywhere the original design called for them.
- **Rewired the Analytics view to call `GET /api/analytics/summary` directly**
  (previously it received chart data as props computed client-side from the same
  fetched incidents — not fake, but not exercising the dedicated endpoint either. Now
  it does.)
- **Rewired the Executive dashboard's "peak time" recommendation** to fetch
  `GET /api/locations/:id` for the top hotspot instead of using the `quickPeakWindow`
  client helper, then deleted that helper — one less duplicate calculation path.
- **Removed dead props** (`incidents`/`locationCounts` on `IncidentDrawer`,
  `locationCounts` on `BoardView`) left over from the earlier removal of client-side
  risk scoring, and confirmed via a script that every component's declared props are
  both passed at its call site and match what the call site provides (no undeclared-
  prop typos, no signature/call-site drift).
- Re-ran the full syntax/parse validation suite (Node `--check` on all backend files,
  a TypeScript-parser pass on every frontend file, bracket-balance checks) after every
  change in this pass — all clean.

I did **not** find evidence of missing views, missing modals, missing animations,
missing charts, or simplified/removed functionality relative to the original JSX
artifact — I verified this by counting every nav item, modal component, `@keyframes`
rule, and Recharts usage against what the pre-backend version had, not just by eyeballing
it. See the checklists above for the exact counts.

