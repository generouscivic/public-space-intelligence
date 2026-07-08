const { pool } = require("../db");
const logger = require("./logger");

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function insertEvidenceClip(client, incidentId, locationId) {
  const camRes = await client.query(
    "SELECT id FROM cameras WHERE location_id = $1 ORDER BY random() LIMIT 1",
    [locationId]
  );
  const cameraId = camRes.rows[0] ? camRes.rows[0].id : null;
  const duration = `${Math.floor(Math.random() * 3)}m ${10 + Math.floor(Math.random() * 49)}s`;
  await client.query(
    "INSERT INTO evidence_clips (incident_id, camera_id, duration_label) VALUES ($1, $2, $3)",
    [incidentId, cameraId, duration]
  );
}

async function tick() {
  const client = await pool.connect();
  try {
    const { rows: locations } = await client.query("SELECT * FROM locations");
    const openRes = await client.query("SELECT count(*)::int AS c FROM incidents WHERE status = 'Detected'");
    const openCount = openRes.rows[0].c;

    for (const loc of locations) {
      const lastRes = await client.query(
        "SELECT * FROM sensor_readings WHERE location_id = $1 ORDER BY recorded_at DESC LIMIT 1",
        [loc.id]
      );
      const prev = lastRes.rows[0] || {
        decibel: loc.decibel_limit - 10,
        speed: loc.speed_limit - 5,
        fireworks: false,
        after_hours: false,
      };
      const spike = Math.random() < 0.05;
      const decibel = clamp(Math.round(Number(prev.decibel) + (Math.random() * 10 - 5) + (spike ? 18 : 0)), 30, 100);
      const speed = clamp(Math.round(Number(prev.speed) + (Math.random() * 6 - 3) + (spike ? 16 : 0)), 0, 60);
      const fireworks = Math.random() < 0.01;
      const afterHours = Math.random() < 0.08 ? !prev.after_hours : prev.after_hours;

      await client.query(
        "INSERT INTO sensor_readings (location_id, decibel, speed, fireworks, after_hours) VALUES ($1,$2,$3,$4,$5)",
        [loc.id, decibel, speed, fireworks, afterHours]
      );

      if (openCount >= 8 || Math.random() > 0.25) continue;

      let typeKey = null;
      let severity = "Low";
      let metrics = {};
      if (decibel > loc.decibel_limit) {
        typeKey = "noise";
        severity = decibel > loc.decibel_limit + 15 ? "High" : "Medium";
        metrics = { peakDecibel: decibel, durationSec: 20 + Math.floor(Math.random() * 70) };
      } else if (speed > loc.speed_limit) {
        typeKey = "speed";
        severity = speed > loc.speed_limit + 10 ? "High" : "Medium";
        metrics = { peakSpeed: speed, durationSec: 5 + Math.floor(Math.random() * 20), maneuvers: 1 + Math.floor(Math.random() * 3) };
      } else if (fireworks) {
        typeKey = "fireworks";
        severity = "Critical";
        metrics = { peakDecibel: 90 + Math.floor(Math.random() * 15), durationSec: 10 + Math.floor(Math.random() * 40) };
      } else if (afterHours && Math.random() < 0.4) {
        typeKey = "afterhours";
        severity = "Medium";
      } else {
        continue;
      }

      const id = "PSI-" + Date.now().toString(36).toUpperCase() + Math.floor(10 + Math.random() * 89);
      await client.query(
        `INSERT INTO incidents (id, location_id, type_key, severity, status, metrics)
         VALUES ($1,$2,$3,$4,'Detected',$5)`,
        [id, loc.id, typeKey, severity, JSON.stringify(metrics)]
      );
      await client.query(
        `INSERT INTO incident_events (incident_id, status, actor, note)
         VALUES ($1,'Detected','Sensor Network','Auto-detected via threshold breach and logged for review.')`,
        [id]
      );
      await insertEvidenceClip(client, id, loc.id);
      logger.info("sensor-sim", `new incident ${id} (${typeKey}, ${severity}) at ${loc.name}`);
    }
  } catch (err) {
    logger.error("sensor-sim", "tick failed:", err.message);
  } finally {
    client.release();
  }
}

function startSensorSimulator() {
  logger.info("sensor-sim", "started — writing simulated readings every 8s");
  setInterval(tick, 8000);
}

module.exports = { startSensorSimulator, insertEvidenceClip };
