const express = require("express");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

const VALID_RECIPIENTS = ["Security", "Bylaw Officer", "Parks Staff", "Police Liaison"];

router.get(
  "/",
  requireRole("Admin", "Supervisor"),
  ah(async (req, res) => {
    const { rows } = await pool.query(`
      SELECT b.id, b.incident_id, b.message, b.created_at, u.name AS sent_by_name,
             coalesce(array_agg(r.recipient) FILTER (WHERE r.recipient IS NOT NULL), '{}') AS recipients
      FROM broadcasts b
      LEFT JOIN broadcast_recipients r ON r.broadcast_id = b.id
      LEFT JOIN users u ON u.id = b.sent_by
      GROUP BY b.id, u.name
      ORDER BY b.created_at DESC
      LIMIT 100
    `);
    res.json(rows);
  })
);

router.post(
  "/",
  ah(async (req, res) => {
    const { incidentId, message, recipients } = req.body || {};
    if (!message || !Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: "message and at least one recipient are required" });
    }
    const invalid = recipients.filter((r) => !VALID_RECIPIENTS.includes(r));
    if (invalid.length) {
      return res.status(400).json({ error: `Invalid recipients: ${invalid.join(", ")}` });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        "INSERT INTO broadcasts (incident_id, message, sent_by) VALUES ($1,$2,$3) RETURNING *",
        [incidentId || null, message, req.user.id]
      );
      const broadcast = rows[0];
      for (const recipient of recipients) {
        await client.query(
          "INSERT INTO broadcast_recipients (broadcast_id, recipient) VALUES ($1,$2)",
          [broadcast.id, recipient]
        );
      }
      await client.query("COMMIT");
      res.status(201).json({ ...broadcast, recipients });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  })
);

module.exports = router;
