const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

router.get(
  "/",
  ah(async (req, res) => {
    const { rows } = await pool.query(`
      SELECT DISTINCT ON (location_id) location_id, decibel, speed, fireworks, after_hours, recorded_at
      FROM sensor_readings
      ORDER BY location_id, recorded_at DESC
    `);
    res.json(rows);
  })
);

router.get(
  "/:locationId/history",
  ah(async (req, res) => {
    const hours = Math.min(Math.max(Number(req.query.hours) || 24, 1), 720);
    const { rows } = await pool.query(
      `SELECT decibel, speed, fireworks, after_hours, recorded_at
       FROM sensor_readings
       WHERE location_id = $1 AND recorded_at > now() - ($2 || ' hours')::interval
       ORDER BY recorded_at ASC`,
      [req.params.locationId, String(hours)]
    );
    res.json(rows);
  })
);

module.exports = router;
