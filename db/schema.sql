-- Public Space Intelligence — PostgreSQL schema
-- Safe to re-run: every statement is idempotent (IF NOT EXISTS / CREATE OR REPLACE).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Locations: parks and community centres under monitoring
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS locations (
  id             text PRIMARY KEY,
  name           text NOT NULL,
  type           text NOT NULL CHECK (type IN ('Park', 'Community Centre')),
  zone           text NOT NULL,
  map_x          numeric NOT NULL,
  map_y          numeric NOT NULL,
  decibel_limit  integer NOT NULL DEFAULT 65,
  speed_limit    integer NOT NULL DEFAULT 20,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Users: Admin / Supervisor / Security / Bylaw Officer accounts.
-- Security and Bylaw Officer rows also act as the on-duty officer roster
-- used by Smart Dispatch (map_x / map_y = simulated current position).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  email          text NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  role           text NOT NULL CHECK (role IN ('Admin', 'Supervisor', 'Security', 'Bylaw Officer')),
  on_duty        boolean NOT NULL DEFAULT true,
  map_x          numeric NOT NULL DEFAULT 50,
  map_y          numeric NOT NULL DEFAULT 50,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Cameras: municipal CCTV feeds tied to a location
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cameras (
  id           text PRIMARY KEY,
  location_id  text NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  label        text NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cameras_location ON cameras(location_id);

-- ---------------------------------------------------------------------------
-- Incidents and their audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS incidents (
  id             text PRIMARY KEY,
  location_id    text NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  type_key       text NOT NULL CHECK (type_key IN
                    ('noise','speed','fireworks','afterhours','repeat','vandalism','vehicle','crowd')),
  severity       text NOT NULL CHECK (severity IN ('Low','Medium','High','Critical')),
  status         text NOT NULL DEFAULT 'Detected' CHECK (status IN
                    ('Detected','Reviewed','Assigned','Resolved','Archived')),
  assigned_role  text CHECK (assigned_role IN ('Security','Bylaw Officer')),
  assigned_to    uuid REFERENCES users(id),
  metrics        jsonb NOT NULL DEFAULT '{}'::jsonb,
  detected_at    timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_incidents_location    ON incidents(location_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status       ON incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_type         ON incidents(type_key);
CREATE INDEX IF NOT EXISTS idx_incidents_detected_at  ON incidents(detected_at);

-- One row per status change; the Case History timeline in the UI reads this table.
CREATE TABLE IF NOT EXISTS incident_events (
  id            bigserial PRIMARY KEY,
  incident_id   text NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  status        text NOT NULL CHECK (status IN ('Detected','Reviewed','Assigned','Resolved','Archived')),
  actor         text NOT NULL,
  note          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_incident_events_incident ON incident_events(incident_id);

-- Evidence clip placeholders (no real video storage in this MVP — see README).
CREATE TABLE IF NOT EXISTS evidence_clips (
  id              bigserial PRIMARY KEY,
  incident_id     text NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  camera_id       text REFERENCES cameras(id),
  duration_label  text NOT NULL DEFAULT '0m 0s',
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evidence_clips_incident ON evidence_clips(incident_id);

-- ---------------------------------------------------------------------------
-- Maintenance detection: broken lights, bins, graffiti, fallen trees, benches
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_issues (
  id            text PRIMARY KEY,
  location_id   text NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  type_key      text NOT NULL CHECK (type_key IN ('light','bin','graffiti','tree','bench')),
  status        text NOT NULL DEFAULT 'Reported' CHECK (status IN ('Reported','Scheduled','Resolved')),
  reported_at   timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_location ON maintenance_issues(location_id);

-- ---------------------------------------------------------------------------
-- Emergency broadcasts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS broadcasts (
  id            bigserial PRIMARY KEY,
  incident_id   text REFERENCES incidents(id) ON DELETE SET NULL,
  message       text NOT NULL,
  sent_by       uuid REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id             bigserial PRIMARY KEY,
  broadcast_id   bigint NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,
  recipient      text NOT NULL CHECK (recipient IN ('Security','Bylaw Officer','Parks Staff','Police Liaison'))
);
CREATE INDEX IF NOT EXISTS idx_broadcast_recipients_broadcast ON broadcast_recipients(broadcast_id);

-- ---------------------------------------------------------------------------
-- Sensor telemetry (decibel / speed / fireworks / after-hours motion)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sensor_readings (
  id            bigserial PRIMARY KEY,
  location_id   text NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  decibel       numeric NOT NULL,
  speed         numeric NOT NULL,
  fireworks     boolean NOT NULL DEFAULT false,
  after_hours   boolean NOT NULL DEFAULT false,
  recorded_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_location_time ON sensor_readings(location_id, recorded_at DESC);

-- ---------------------------------------------------------------------------
-- Patrol heat-map recommendation snapshots (regenerated on each request to
-- GET /api/patrol/heatmap — kept as a table so recommendations are auditable)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patrol_recommendations (
  id                  bigserial PRIMARY KEY,
  location_id         text NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  rank                integer NOT NULL,
  incident_count_90d  integer NOT NULL,
  peak_window         text,
  generated_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Weather (simulated feed; a real deployment would call a weather API)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS weather (
  id            bigserial PRIMARY KEY,
  condition     text NOT NULL,
  temp_c        numeric NOT NULL,
  visibility    text NOT NULL,
  note          text,
  recorded_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_weather_recorded_at ON weather(recorded_at DESC);
