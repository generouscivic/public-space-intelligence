# Public Space Intelligence

AI-assisted command centre for parks and community-centre safety — a public-space
safety dashboard, incident map, sensor alerts, and AI-assisted incident workflow,
built as a full production stack: React frontend, Express + PostgreSQL backend, JWT
auth, and role-based permissions.

**Start here:** [`AUDIT.md`](./AUDIT.md) is a plain answer to "what's actually
implemented vs. simulated," written for anyone auditing this before relying on it.

```
public-space-intelligence-production/
├── AUDIT.md              ← read this first
├── README.md              ← you are here
├── docker-compose.yml     ← one-command local stack (Postgres + backend + frontend)
├── backend/                Express API + PostgreSQL schema/seed
└── frontend/                React (Vite) dashboard
```

## Demo logins

Every seeded account uses the password **`Demo1234!`**

| Role | Email |
|---|---|
| Admin | `admin@publicspace.ai` |
| Supervisor | `supervisor@publicspace.ai` |
| Security | `security@publicspace.ai` |
| Bylaw Officer | `bylaw@publicspace.ai` |

The login screen has one-click buttons that fill these in for you.

---

## Quickest path: Docker Compose

Requires Docker (and Docker Compose, bundled with modern Docker Desktop).

```bash
docker compose up --build
```

This starts Postgres, applies the schema (idempotent — safe to run every time), and
boots the API on `:4000` and the frontend on `:5173`.

**One-time step:** seed the database with demo data (locations, officers, incidents,
maintenance issues):

```bash
docker compose exec backend npm run db:seed
```

Then open **http://localhost:5173** and sign in with one of the demo accounts above.

---

## Manual local setup (no Docker)

### 1. Database
Install PostgreSQL locally (or use any hosted Postgres) and create a database:

```bash
createdb psi
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# edit .env — at minimum set DATABASE_URL to point at your Postgres instance
npm install
npm run db:seed     # applies schema.sql, then inserts demo data
npm start            # or `npm run dev` for auto-restart on file changes
```

The API listens on `http://localhost:4000` by default. Check `http://localhost:4000/health`.

### 3. Frontend

```bash
cd frontend
cp .env.example .env
# edit .env if your backend isn't at http://localhost:4000
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

---

## Production deployment

### Backend → Railway

1. Push this repo (or just the `backend/` folder) to a Git repository.
2. In Railway: **New Project → Deploy from GitHub repo**, pointing at `backend/` as the
   root directory (or deploy the whole repo and set the service's root to `backend`).
3. Add a **PostgreSQL** plugin to the project. Railway will inject a `DATABASE_URL`
   variable automatically — reference it in the backend service's variables.
4. Set the remaining environment variables on the backend service (see
   `backend/.env.example`):
   - `JWT_SECRET` — generate one with `openssl rand -hex 32`
   - `PGSSL=true`
   - `CORS_ORIGIN` — set this to your deployed frontend's URL once you have it
5. `backend/railway.json` is already configured: on each deploy it runs
   `npm run db:schema` (idempotent — creates tables if they don't exist yet, never
   drops data) and then starts the server.
6. **After the first deploy**, run the seed script once from the Railway shell (or
   locally against the Railway `DATABASE_URL`):
   ```bash
   npm run db:seed
   ```
   Re-running `db:seed` after that will insert additional random incidents on top of
   the existing set (it does not delete anything) — only run it again intentionally.

### Frontend → Vercel / Netlify / Railway static

The frontend is a standard Vite app — `npm run build` produces static files in
`frontend/dist/`.

- **Vercel/Netlify**: point the project at `frontend/`, build command `npm run
  build`, output directory `dist`. Set the environment variable `VITE_API_URL` to
  your deployed backend's URL (e.g. `https://psi-backend.up.railway.app`).
- **Railway (static)**: deploy `frontend/` as a service using `frontend/Dockerfile`,
  which builds and serves the app with `vite preview`. Set `VITE_API_URL` as a build-time
  environment variable on that service.

Once both are deployed, update the backend's `CORS_ORIGIN` to the frontend's real URL
and redeploy the backend.

---

## API reference

Base path: `/api`. All routes except `/api/auth/login` require `Authorization: Bearer
<token>`.

| Method & path | Notes |
|---|---|
| `POST /api/auth/login` | `{ email, password }` → `{ token, user }` |
| `GET /api/auth/me` | Current user profile |
| `GET /api/incidents` | Query params: `status`, `severity`, `typeKey`, `locationId` |
| `GET /api/incidents/:id` | Full detail incl. case history and evidence |
| `POST /api/incidents` | Manually report an incident (Security/Supervisor/Admin) |
| `PATCH /api/incidents/:id/advance` | Moves the incident to the next workflow stage; role-checked server-side |
| `GET /api/locations` | All locations with live active/90-day counts |
| `GET /api/locations/:id` | One location + repeat-incident intelligence + latest sensor reading |
| `GET /api/sensors` | Latest reading per location |
| `GET /api/sensors/:locationId/history?hours=24` | Time series |
| `GET /api/users` | Officer roster (Admin/Supervisor/Security/Bylaw Officer) |
| `POST /api/users` | Create a user (Admin only) |
| `PATCH /api/users/:id` | Update role/on-duty status (Admin only) |
| `GET /api/cctv/cameras?locationId=` | Camera list |
| `GET /api/broadcasts` | Broadcast history (Admin/Supervisor) |
| `POST /api/broadcasts` | Send an emergency broadcast |
| `GET /api/maintenance?status=` | Maintenance issue list |
| `POST /api/maintenance` | Report a new issue |
| `PATCH /api/maintenance/:id/advance` | Reported → Scheduled → Resolved (Admin/Supervisor) |
| `GET /api/analytics/summary` | Aggregated stats for the Analytics view |
| `GET /api/patrol/heatmap` | Ranked patrol recommendation (also snapshotted to `patrol_recommendations`) |
| `GET /api/weather/current` | Latest simulated weather reading |
| `GET /api/ai/incidents/:id/recommendation` | Risk score, priority, smart dispatch, AI summary, similar incidents |

---

## Tech stack

- **Frontend**: React 18, Vite, Tailwind CSS, Recharts, lucide-react
- **Backend**: Node.js, Express, `pg` (node-postgres), `jsonwebtoken`, `bcryptjs`, `morgan`
- **Database**: PostgreSQL
- **Deployment**: Railway (backend + Postgres), any static host (frontend), Docker/Docker Compose for local dev
