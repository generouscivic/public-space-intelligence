const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");
const ai = require("../lib/ai");

const router = express.Router();

router.get(
  "/",
  ah(async (req, res) => {
    const { rows } = await pool.query(`
      SELECT l.*,
        (SELECT count(*)::int FROM incidents i WHERE i.location_id = l.id AND i.status <> 'Archived') AS active_incidents,
        (SELECT count(*)::int FROM incidents i WHERE i.location_id = l.id AND i.detected_at > now() - interval '90 days') AS count_90d
      FROM locations l
      ORDER BY l.name
    `);
    res.json(rows);
  })
);

router.get(
  "/:id",
  ah(async (req, res) => {
    const { rows } = await pool.query("SELECT * FROM locations WHERE id = $1", [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Location not found" });
    const intel = await ai.locationIntel(req.params.id);
    const sensorRes = await pool.query(
      "SELECT * FROM sensor_readings WHERE location_id = $1 ORDER BY recorded_at DESC LIMIT 1",
      [req.params.id]
    );
    res.json({ ...rows[0], intel, latestSensor: sensorRes.rows[0] || null });
  })
);

module.exports = router;
