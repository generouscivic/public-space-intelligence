const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

router.get(
  "/summary",
  ah(async (req, res) => {
    const totalRes = await pool.query("SELECT count(*)::int AS c FROM incidents");
    const bySeverity = await pool.query("SELECT severity, count(*)::int AS c FROM incidents GROUP BY severity");
    const byType = await pool.query("SELECT type_key, count(*)::int AS c FROM incidents GROUP BY type_key");
    const topLocations = await pool.query(`
      SELECT l.name, count(i.id)::int AS c
      FROM locations l
      LEFT JOIN incidents i ON i.location_id = l.id AND i.detected_at > now() - interval '90 days'
      GROUP BY l.name
      ORDER BY c DESC
      LIMIT 8
    `);
    const last14Days = await pool.query(`
      SELECT gs.day, coalesce(cnt.c, 0)::int AS c
      FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') AS gs(day)
      LEFT JOIN (
        SELECT date_trunc('day', detected_at) AS day, count(*)::int AS c
        FROM incidents WHERE detected_at > now() - interval '14 days'
        GROUP BY 1
      ) cnt ON cnt.day = gs.day
      ORDER BY gs.day
    `);
    const avgResolutionHours = await pool.query(`
      SELECT i.severity, avg(extract(epoch FROM (e2.created_at - e1.created_at)) / 3600) AS avg_hours
      FROM incidents i
      JOIN incident_events e1 ON e1.incident_id = i.id AND e1.status = 'Detected'
      JOIN incident_events e2 ON e2.incident_id = i.id AND e2.status = 'Resolved'
      GROUP BY i.severity
    `);
    const avgDispatch = await pool.query(`
      SELECT avg(extract(epoch FROM (e2.created_at - e1.created_at)) / 60) AS avg_minutes
      FROM incident_events e1
      JOIN incident_events e2 ON e2.incident_id = e1.incident_id AND e2.status = 'Assigned'
      WHERE e1.status = 'Detected'
    `);
    const resolvedRes = await pool.query(
      "SELECT count(*)::int AS c FROM incidents WHERE status IN ('Resolved','Archived')"
    );

    res.json({
      total: totalRes.rows[0].c,
      resolved: resolvedRes.rows[0].c,
      bySeverity: bySeverity.rows,
      byType: byType.rows,
      topLocations: topLocations.rows,
      last14Days: last14Days.rows,
      avgResolutionHoursBySeverity: avgResolutionHours.rows,
      avgDispatchMinutes: avgDispatch.rows[0].avg_minutes ? Math.round(avgDispatch.rows[0].avg_minutes) : 0,
    });
  })
);

module.exports = router;
