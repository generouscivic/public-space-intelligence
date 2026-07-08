require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : false,
});

const schemaOnly = process.argv.includes("--schema-only");

/* ---------------------------------------------------------------------- */
/* Seed data — mirrors the demo dataset used throughout the dashboard.     */
/* ---------------------------------------------------------------------- */

const LOCATIONS = [
  { id: "L01", name: "Cedar Ridge Park", type: "Park", zone: "North District", x: 18, y: 20, decibelLimit: 65, speedLimit: 20 },
  { id: "L02", name: "Riverside Community Centre", type: "Community Centre", zone: "Riverside District", x: 63, y: 16, decibelLimit: 60, speedLimit: 15 },
  { id: "L03", name: "Maple Grove Park", type: "Park", zone: "Central District", x: 44, y: 38, decibelLimit: 65, speedLimit: 20 },
  { id: "L04", name: "Willowbrook Park", type: "Park", zone: "West District", x: 11, y: 56, decibelLimit: 65, speedLimit: 20 },
  { id: "L05", name: "Sunset Bluff Community Centre", type: "Community Centre", zone: "West District", x: 21, y: 74, decibelLimit: 60, speedLimit: 15 },
  { id: "L06", name: "Harborview Park", type: "Park", zone: "Riverside District", x: 79, y: 33, decibelLimit: 65, speedLimit: 20 },
  { id: "L07", name: "Northgate Community Centre", type: "Community Centre", zone: "North District", x: 36, y: 10, decibelLimit: 60, speedLimit: 15 },
  { id: "L08", name: "Elm Street Park", type: "Park", zone: "Central District", x: 52, y: 54, decibelLimit: 65, speedLimit: 20 },
  { id: "L09", name: "Pinecrest Park", type: "Park", zone: "East District", x: 86, y: 58, decibelLimit: 65, speedLimit: 20 },
  { id: "L10", name: "Lakeside Community Centre", type: "Community Centre", zone: "East District", x: 90, y: 80, decibelLimit: 60, speedLimit: 15 },
  { id: "L11", name: "Birchwood Park", type: "Park", zone: "South District", x: 39, y: 88, decibelLimit: 65, speedLimit: 20 },
  { id: "L12", name: "Founders Square Park", type: "Park", zone: "Central District", x: 59, y: 74, decibelLimit: 65, speedLimit: 20 },
];

const CAMERAS = LOCATIONS.map((l, i) => ({
  id: "CAM-" + String(i + 1).padStart(2, "0"),
  locationId: l.id,
  label: l.name + " — Main Entrance",
})).concat([
  { id: "CAM-13", locationId: "L01", label: "Cedar Ridge Park — North Lot" },
  { id: "CAM-14", locationId: "L06", label: "Harborview Park — Waterfront" },
]);

// Password for every seeded account. Change in a real deployment.
const DEMO_PASSWORD = "Demo1234!";

const OFFICERS = [
  { name: "Morgan Reyes", email: "admin@publicspace.ai", role: "Admin", onDuty: true, x: 50, y: 50 },
  { name: "Alicia Grant", email: "supervisor@publicspace.ai", role: "Supervisor", onDuty: true, x: 50, y: 50 },
  { name: "Ben Turner", email: "supervisor2@publicspace.ai", role: "Supervisor", onDuty: true, x: 40, y: 40 },
  { name: "Marcus Webb", email: "security@publicspace.ai", role: "Security", onDuty: true, x: 25, y: 30 },
  { name: "Priya Anand", email: "security2@publicspace.ai", role: "Security", onDuty: true, x: 70, y: 24 },
  { name: "Jordan Lee", email: "security3@publicspace.ai", role: "Security", onDuty: true, x: 46, y: 62 },
  { name: "Sam Okafor", email: "security4@publicspace.ai", role: "Security", onDuty: false, x: 15, y: 78 },
  { name: "Dana Whitfield", email: "bylaw@publicspace.ai", role: "Bylaw Officer", onDuty: true, x: 55, y: 47 },
  { name: "Théo Marchand", email: "bylaw2@publicspace.ai", role: "Bylaw Officer", onDuty: true, x: 82, y: 68 },
  { name: "Renee Castillo", email: "bylaw3@publicspace.ai", role: "Bylaw Officer", onDuty: false, x: 30, y: 14 },
];

const TYPE_KEYS = ["noise", "speed", "fireworks", "afterhours", "repeat", "vandalism", "vehicle", "crowd"];
const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const STAGES = ["Detected", "Reviewed", "Assigned", "Resolved", "Archived"];

const DETAILED_INCIDENTS = [
  { loc: "L01", type: "noise", sev: "Medium", status: "Detected", agoMin: 8 },
  { loc: "L06", type: "fireworks", sev: "Critical", status: "Detected", agoMin: 22 },
  { loc: "L09", type: "afterhours", sev: "Medium", status: "Detected", agoMin: 40 },
  { loc: "L03", type: "speed", sev: "High", status: "Reviewed", agoMin: 65 },
  { loc: "L02", type: "crowd", sev: "Low", status: "Reviewed", agoMin: 95 },
  { loc: "L08", type: "vandalism", sev: "Medium", status: "Reviewed", agoMin: 140 },
  { loc: "L04", type: "repeat", sev: "High", status: "Assigned", agoMin: 190 },
  { loc: "L11", type: "vehicle", sev: "Medium", status: "Assigned", agoMin: 220 },
  { loc: "L07", type: "afterhours", sev: "Low", status: "Assigned", agoMin: 260 },
  { loc: "L05", type: "noise", sev: "Medium", status: "Resolved", agoMin: 340 },
  { loc: "L01", type: "speed", sev: "High", status: "Resolved", agoMin: 410 },
  { loc: "L01", type: "noise", sev: "Medium", status: "Resolved", agoMin: 480 },
  { loc: "L12", type: "repeat", sev: "High", status: "Resolved", agoMin: 560 },
  { loc: "L10", type: "fireworks", sev: "Critical", status: "Resolved", agoMin: 300 },
];

const MAINTENANCE_SPECS = [
  { loc: "L01", type: "light", status: "Reported", agoMin: 5000 },
  { loc: "L03", type: "bin", status: "Reported", agoMin: 2200 },
  { loc: "L08", type: "graffiti", status: "Scheduled", agoMin: 12000 },
  { loc: "L11", type: "tree", status: "Reported", agoMin: 900 },
  { loc: "L06", type: "bench", status: "Scheduled", agoMin: 20000 },
  { loc: "L09", type: "light", status: "Resolved", agoMin: 40000 },
  { loc: "L02", type: "bin", status: "Resolved", agoMin: 30000 },
  { loc: "L04", type: "graffiti", status: "Reported", agoMin: 1500 },
];

/* ---------------------------------------------------------------------- */
/* Helpers                                                                 */
/* ---------------------------------------------------------------------- */

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randomId(prefix) {
  return prefix + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();
}
function snapToWeekday(d, dowOptions) {
  const target = pick(dowOptions);
  const diff = (d.getDay() - target + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}
function buildMetrics(typeKey, loc) {
  if (typeKey === "noise") return { peakDecibel: loc.decibelLimit + 8 + Math.floor(Math.random() * 20), durationSec: 20 + Math.floor(Math.random() * 90) };
  if (typeKey === "speed") return { peakSpeed: loc.speedLimit + 8 + Math.floor(Math.random() * 25), durationSec: 5 + Math.floor(Math.random() * 20), maneuvers: 1 + Math.floor(Math.random() * 3) };
  if (typeKey === "fireworks") return { peakDecibel: 90 + Math.floor(Math.random() * 15), durationSec: 10 + Math.floor(Math.random() * 40) };
  if (typeKey === "crowd") return { peopleEstimate: 8 + Math.floor(Math.random() * 30), durationSec: 300 + Math.floor(Math.random() * 1800) };
  return { durationSec: 30 + Math.floor(Math.random() * 120) };
}

async function insertIncidentWithHistory(client, { locationId, typeKey, severity, status, detectedAt, officers }) {
  const loc = LOCATIONS.find((l) => l.id === locationId);
  const id = randomId("PSI");
  const idx = STAGES.indexOf(status);
  let assignedUser = null;
  if (idx >= 2) {
    const role = pick(["Security", "Bylaw Officer"]);
    const candidates = officers.filter((o) => o.role === role);
    assignedUser = pick(candidates);
  }
  const metrics = buildMetrics(typeKey, loc);

  await client.query(
    `INSERT INTO incidents (id, location_id, type_key, severity, status, assigned_role, assigned_to, metrics, detected_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
    [id, locationId, typeKey, severity, status, assignedUser ? assignedUser.role : null, assignedUser ? assignedUser.id : null, JSON.stringify(metrics), detectedAt]
  );

  let t = new Date(detectedAt);
  await client.query(
    `INSERT INTO incident_events (incident_id, status, actor, note, created_at)
     VALUES ($1,'Detected','Sensor Network','Auto-detected via threshold breach and logged for review.',$2)`,
    [id, t]
  );
  if (idx >= 1) {
    t = new Date(t.getTime() + (10 + Math.random() * 25) * 60000);
    const actor = pick(officers.filter((o) => o.role === "Supervisor")).name + " (Supervisor)";
    await client.query(
      `INSERT INTO incident_events (incident_id, status, actor, note, created_at)
       VALUES ($1,'Reviewed',$2,'Reviewed sensor data and footage, confirmed as a valid incident.',$3)`,
      [id, actor, t]
    );
  }
  if (idx >= 2) {
    t = new Date(t.getTime() + (5 + Math.random() * 20) * 60000);
    const actor = pick(officers.filter((o) => o.role === "Supervisor")).name + " (Supervisor)";
    const note = `Assigned to ${assignedUser.name} (${assignedUser.role}) for response.`;
    await client.query(
      `INSERT INTO incident_events (incident_id, status, actor, note, created_at) VALUES ($1,'Assigned',$2,$3,$4)`,
      [id, actor, note, t]
    );
  }
  if (idx >= 3) {
    t = new Date(t.getTime() + (15 + Math.random() * 40) * 60000);
    const actor = `${assignedUser.name} (${assignedUser.role})`;
    await client.query(
      `INSERT INTO incident_events (incident_id, status, actor, note, created_at)
       VALUES ($1,'Resolved',$2,'Attended the scene, addressed the issue, and closed the response.',$3)`,
      [id, actor, t]
    );
  }
  if (idx >= 4) {
    t = new Date(t.getTime() + (30 + Math.random() * 120) * 60000);
    const actor = pick(officers.filter((o) => o.role === "Admin")).name + " (Admin)";
    await client.query(
      `INSERT INTO incident_events (incident_id, status, actor, note, created_at)
       VALUES ($1,'Archived',$2,'Case archived after final review and record-keeping.',$3)`,
      [id, actor, t]
    );
  }

  const camRes = await client.query("SELECT id FROM cameras WHERE location_id = $1 ORDER BY random() LIMIT 1", [locationId]);
  const cameraId = camRes.rows[0] ? camRes.rows[0].id : null;
  const duration = `${Math.floor(Math.random() * 3)}m ${10 + Math.floor(Math.random() * 49)}s`;
  await client.query(
    "INSERT INTO evidence_clips (incident_id, camera_id, duration_label) VALUES ($1,$2,$3)",
    [id, cameraId, duration]
  );

  return id;
}

/* ---------------------------------------------------------------------- */
/* Main                                                                     */
/* ---------------------------------------------------------------------- */

async function run() {
  const client = await pool.connect();
  try {
    console.log("Applying schema...");
    const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
    await client.query(schemaSql);
    console.log("Schema applied.");

    if (schemaOnly) {
      console.log("Schema-only mode — skipping seed data.");
      return;
    }

    console.log("Seeding locations...");
    for (const l of LOCATIONS) {
      await client.query(
        `INSERT INTO locations (id, name, type, zone, map_x, map_y, decibel_limit, speed_limit)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, zone = EXCLUDED.zone`,
        [l.id, l.name, l.type, l.zone, l.x, l.y, l.decibelLimit, l.speedLimit]
      );
    }

    console.log("Seeding cameras...");
    for (const c of CAMERAS) {
      await client.query(
        `INSERT INTO cameras (id, location_id, label) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.locationId, c.label]
      );
    }

    console.log("Seeding users (demo password for all accounts: " + DEMO_PASSWORD + ")...");
    const officers = [];
    for (const o of OFFICERS) {
      const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
      const { rows } = await client.query(
        `INSERT INTO users (name, email, password_hash, role, on_duty, map_x, map_y)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role
         RETURNING id, name, role`,
        [o.name, o.email, hash, o.role, o.onDuty, o.x, o.y]
      );
      officers.push(rows[0]);
    }

    console.log("Seeding incidents (recent, detailed set across every stage)...");
    const now = Date.now();
    for (const s of DETAILED_INCIDENTS) {
      await insertIncidentWithHistory(client, {
        locationId: s.loc,
        typeKey: s.type,
        severity: s.sev,
        status: s.status,
        detectedAt: new Date(now - s.agoMin * 60000),
        officers,
      });
    }

    console.log("Seeding incidents (90-day hotspot history for repeat-incident intelligence)...");
    for (let i = 0; i < 15; i++) {
      const d = snapToWeekday(new Date(now - (1 + Math.random() * 88) * 86400000), [5, 6]);
      d.setHours(pick([22, 23, 0, 1]), 5 + Math.floor(Math.random() * 50), 0, 0);
      await insertIncidentWithHistory(client, {
        locationId: "L01",
        typeKey: Math.random() < 0.55 ? "noise" : "speed",
        severity: Math.random() < 0.3 ? "High" : "Medium",
        status: "Archived",
        detectedAt: d,
        officers,
      });
    }
    for (let i = 0; i < 10; i++) {
      const d = snapToWeekday(new Date(now - (1 + Math.random() * 88) * 86400000), [5, 6, 0]);
      d.setHours(pick([20, 21, 22, 23]), Math.floor(Math.random() * 60), 0, 0);
      await insertIncidentWithHistory(client, {
        locationId: "L06",
        typeKey: Math.random() < 0.5 ? "fireworks" : "crowd",
        severity: pick(["Medium", "High"]),
        status: "Archived",
        detectedAt: d,
        officers,
      });
    }
    const others = LOCATIONS.filter((l) => l.id !== "L01" && l.id !== "L06");
    for (let i = 0; i < 12; i++) {
      const d = new Date(now - (1 + Math.random() * 88) * 86400000);
      const loc = pick(others);
      await insertIncidentWithHistory(client, {
        locationId: loc.id,
        typeKey: pick(TYPE_KEYS),
        severity: pick(SEVERITIES),
        status: "Archived",
        detectedAt: d,
        officers,
      });
    }

    console.log("Seeding maintenance issues...");
    for (const s of MAINTENANCE_SPECS) {
      await client.query(
        `INSERT INTO maintenance_issues (id, location_id, type_key, status, reported_at)
         VALUES ($1,$2,$3,$4,$5)`,
        [randomId("MX"), s.loc, s.type, s.status, new Date(now - s.agoMin * 60000)]
      );
    }

    console.log("Seeding initial sensor readings...");
    for (const l of LOCATIONS) {
      await client.query(
        `INSERT INTO sensor_readings (location_id, decibel, speed, fireworks, after_hours)
         VALUES ($1,$2,$3,false,false)`,
        [l.id, l.decibelLimit - 12, l.speedLimit - 6]
      );
    }

    console.log("Seeding initial weather reading...");
    await client.query(
      `INSERT INTO weather (condition, temp_c, visibility, note)
       VALUES ('Clear', 20, 'Good', 'Clear, mild conditions — no significant correlation with incident volume.')`
    );

    console.log("");
    console.log("Seed complete. Demo login accounts (password: " + DEMO_PASSWORD + "):");
    console.log("  Admin           admin@publicspace.ai");
    console.log("  Supervisor      supervisor@publicspace.ai");
    console.log("  Security        security@publicspace.ai");
    console.log("  Bylaw Officer   bylaw@publicspace.ai");
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
