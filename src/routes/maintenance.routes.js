const express = require("express");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { ah } = require("../middleware/errorHandler");
const { MAINT_STAGES } = require("../lib/permissions");

const router = express.Router();

router.get(
  "/",
  ah(async (req, res) => {
    const { status } = req.query;
    const params = [];
    let where = "";
    if (status) { params.push(status); where = "WHERE status = $1"; }
    const { rows } = await pool.query(
      `SELECT * FROM maintenance_issues ${where} ORDER BY reported_at DESC`,
      params
    );
    res.json(rows);
  })
);

router.post(
  "/",
  ah(async (req, res) => {
    const { locationId, typeKey } = req.body || {};
    if (!locationId || !typeKey) return res.status(400).json({ error: "locationId and typeKey are required" });
    const id = "MX-" + Date.now().toString(36).toUpperCase();
    const { rows } = await pool.query(
      `INSERT INTO maintenance_issues (id, location_id, type_key, status) VALUES ($1,$2,$3,'Reported') RETURNING *`,
      [id, locationId, typeKey]
    );
    res.status(201).json(rows[0]);
  })
);

router.patch(
  "/:id/advance",
  requireRole("Admin", "Supervisor"),
  ah(async (req, res) => {
    const { rows } = await pool.query("SELECT * FROM maintenance_issues WHERE id = $1", [req.params.id]);
    const issue = rows[0];
    if (!issue) return res.status(404).json({ error: "Maintenance issue not found" });
    const idx = MAINT_STAGES.indexOf(issue.status);
    const nextStatus = MAINT_STAGES[idx + 1];
    if (!nextStatus) return res.status(400).json({ error: "Issue is already resolved" });
    const updated = await pool.query(
      "UPDATE maintenance_issues SET status = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [nextStatus, req.params.id]
    );
    res.json(updated.rows[0]);
  })
);

module.exports = router;
