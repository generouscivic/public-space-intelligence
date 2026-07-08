const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");
const ai = require("../lib/ai");

const router = express.Router();

router.get(
  "/incidents/:id/recommendation",
  ah(async (req, res) => {
    const { rows } = await pool.query("SELECT * FROM incidents WHERE id = $1", [req.params.id]);
    const incident = rows[0];
    if (!incident) return res.status(404).json({ error: "Incident not found" });

    const locRes = await pool.query("SELECT * FROM locations WHERE id = $1", [incident.location_id]);
    const location = locRes.rows[0];
    if (!location) return res.status(500).json({ error: "Incident references an unknown location" });

    const countRes = await pool.query(
      `SELECT count(*)::int AS c FROM incidents
       WHERE location_id = $1 AND detected_at > now() - interval '90 days'`,
      [incident.location_id]
    );
    const count90 = countRes.rows[0].c;

    const risk = ai.riskScore(incident, count90);
    const priority = ai.priorityFromRisk(risk);
    const dispatch = await ai.smartDispatch(location, incident.type_key);
    const similar = await ai.similarIncidents(incident);
    const intel = await ai.locationIntel(incident.location_id);

    res.json({
      incidentId: incident.id,
      riskScore: risk,
      priority,
      summary: ai.aiSummary(incident, location),
      dispatch,
      recommendedResponse: ai.RESPONSE_TEMPLATES[incident.type_key] || "Dispatch for on-site assessment.",
      suggestedFollowUp: ai.FOLLOWUP_TEMPLATES[incident.type_key] || "Monitor for recurrence.",
      similarIncidents: similar,
      locationIntel: intel,
    });
  })
);

module.exports = router;
