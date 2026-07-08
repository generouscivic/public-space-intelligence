const express = require("express");
const bcrypt = require("bcryptjs");
const { pool } = require("../db");
const { requireRole } = require("../middleware/auth");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

router.get(
  "/",
  requireRole("Admin", "Supervisor", "Security", "Bylaw Officer"),
  ah(async (req, res) => {
    const { role } = req.query;
    const params = [];
    let where = "";
    if (role) { params.push(role); where = "WHERE role = $1"; }
    const { rows } = await pool.query(
      `SELECT id, name, email, role, on_duty AS "onDuty", map_x AS "mapX", map_y AS "mapY", created_at AS "createdAt"
       FROM users ${where} ORDER BY role, name`,
      params
    );
    res.json(rows);
  })
);

router.post(
  "/",
  requireRole("Admin"),
  ah(async (req, res) => {
    const { name, email, password, role, mapX, mapY } = req.body || {};
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: "name, email, password and role are required" });
    }
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, map_x, map_y)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, name, email, role, on_duty AS "onDuty"`,
      [name, String(email).toLowerCase(), hash, role, mapX ?? 50, mapY ?? 50]
    );
    res.status(201).json(rows[0]);
  })
);

router.patch(
  "/:id",
  requireRole("Admin"),
  ah(async (req, res) => {
    const { role, onDuty } = req.body || {};
    const { rows } = await pool.query(
      `UPDATE users SET role = COALESCE($1, role), on_duty = COALESCE($2, on_duty)
       WHERE id = $3
       RETURNING id, name, email, role, on_duty AS "onDuty"`,
      [role ?? null, onDuty ?? null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: "User not found" });
    res.json(rows[0]);
  })
);

module.exports = router;
