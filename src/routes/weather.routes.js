const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

router.get(
  "/current",
  ah(async (req, res) => {
    const { rows } = await pool.query("SELECT * FROM weather ORDER BY recorded_at DESC LIMIT 1");
    res.json(rows[0] || null);
  })
);

module.exports = router;
