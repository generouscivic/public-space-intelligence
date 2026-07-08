const express = require("express");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { ah } = require("../middleware/errorHandler");
const { STAGES, canAdvance } = require("../lib/permissions");
const { insertEvidenceClip } = require("../lib/sensorSimulator");

const router = express.Router();

router.get(
  "/",
  ah(async (req, res) => {
    const { status, severity, typeKey, locationId } = req.query;
    const clauses = [];
    const params = [];
    if (status) { params.push(status); clauses.push(`i.status = $${params.length}`); }
    if (severity) { params.push(severity); clauses.push(`i.severity = $${params.length}`); }
    if (typeKey) { params.push(typeKey); clauses.push(`i.type_key = $${params.length}`); }
    if (locationId) { params.push(locationId); clauses.push(`i.location_id = $${params.length}`); }
    const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";

    const { rows } = await pool.query(
      `SELECT i.*, u.name AS assigned_to_name,
         (SELECT row_to_json(ec) FROM (
            SELECT camera_id, duration_label FROM evidence_clips
            WHERE incident_id = i.id ORDER BY created_at DESC LIMIT 1
          ) ec) AS evidence,
         (SELECT coalesce(json_agg(json_build_object('status', ev.status, 'actor', ev.actor, 'note', ev.note, 'created_at', ev.created_at) ORDER BY ev.created_at ASC), '[]'::json)
          FROM incident_events ev WHERE ev.incident_id = i.id) AS history
       FROM incidents i
       LEFT JOIN users u ON u.id = i.assigned_to
       ${where}
       ORDER BY i.detected_at DESC
       LIMIT 500`,
      params
    );
    res.json(rows);
  })
);

router.get(
  "/:id",
  ah(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT i.*, u.name AS assigned_to_name,
         (SELECT row_to_json(ec) FROM (
            SELECT camera_id, duration_label FROM evidence_clips
            WHERE incident_id = i.id ORDER BY created_at DESC LIMIT 1
          ) ec) AS evidence
       FROM incidents i
       LEFT JOIN users u ON u.id = i.assigned_to
       WHERE i.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: "Incident not found" });
    const events = await pool.query(
      "SELECT status, actor, note, created_at FROM incident_events WHERE incident_id = $1 ORDER BY created_at ASC",
      [req.params.id]
    );
    res.json({ ...rows[0], history: events.rows });
  })
);

router.post(
  "/",
  requireRole("Security", "Supervisor", "Admin"),
  ah(async (req, res) => {
    const { locationId, typeKey, severity, metrics } = req.body || {};
    if (!locationId || !typeKey || !severity) {
      return res.status(400).json({ error: "locationId, typeKey and severity are required" });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const id = "PSI-" + Date.now().toString(36).toUpperCase();
      await client.query(
        `INSERT INTO incidents (id, location_id, type_key, severity, status, metrics)
         VALUES ($1,$2,$3,$4,'Detected',$5)`,
        [id, locationId, typeKey, severity, JSON.stringify(metrics || {})]
      );
      await client.query(
        `INSERT INTO incident_events (incident_id, status, actor, note)
         VALUES ($1,'Detected',$2,'Manually reported and logged for review.')`,
        [id, `${req.user.name} (${req.user.role})`]
      );
      await insertEvidenceClip(client, id, locationId);
      await client.query("COMMIT");
      const { rows } = await pool.query("SELECT * FROM incidents WHERE id = $1", [id]);
      res.status(201).json(rows[0]);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  })
);

router.patch(
  "/:id/advance",
  ah(async (req, res) => {
    const { rows } = await pool.query("SELECT * FROM incidents WHERE id = $1", [req.params.id]);
    const incident = rows[0];
    if (!incident) return res.status(404).json({ error: "Incident not found" });

    if (!canAdvance(incident.status, req.user.role)) {
      return res.status(403).json({
        error: `Role ${req.user.role} cannot advance an incident from ${incident.status}`,
      });
    }
    const idx = STAGES.indexOf(incident.status);
    const nextStatus = STAGES[idx + 1];
    if (!nextStatus) return res.status(400).json({ error: "Incident is already archived" });

    let assignedUser = null;
    if (nextStatus === "Assigned") {
      const { assignedToId } = req.body || {};
      if (!assignedToId) return res.status(400).json({ error: "assignedToId is required to move an incident to Assigned" });
      const userRes = await pool.query("SELECT id, name, role FROM users WHERE id = $1", [assignedToId]);
      if (!userRes.rows[0]) return res.status(400).json({ error: "assignedToId does not match a known user" });
      assignedUser = userRes.rows[0];
    }

    let note = "Case archived after final review and record-keeping.";
    if (nextStatus === "Reviewed") note = "Reviewed sensor data and footage, confirmed as a valid incident.";
    if (nextStatus === "Assigned") note = `Assigned to ${assignedUser.name} (${assignedUser.role}) for response.`;
    if (nextStatus === "Resolved") note = (req.body && req.body.note) || "Attended the scene and closed the response.";

    await pool.query(
      `UPDATE incidents
       SET status = $1,
           assigned_role = CASE WHEN $1 = 'Assigned' THEN $2 ELSE assigned_role END,
           assigned_to = CASE WHEN $1 = 'Assigned' THEN $3 ELSE assigned_to END,
           updated_at = now()
       WHERE id = $4`,
      [nextStatus, assignedUser ? assignedUser.role : null, assignedUser ? assignedUser.id : null, req.params.id]
    );
    await pool.query(
      "INSERT INTO incident_events (incident_id, status, actor, note) VALUES ($1,$2,$3,$4)",
      [req.params.id, nextStatus, `${req.user.name} (${req.user.role})`, note]
    );

    const updated = await pool.query(
      `SELECT i.*, u.name AS assigned_to_name
       FROM incidents i LEFT JOIN users u ON u.id = i.assigned_to
       WHERE i.id = $1`,
      [req.params.id]
    );
    res.json(updated.rows[0]);
  })
);

module.exports = router;
