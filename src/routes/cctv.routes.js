const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");

const router = express.Router();

router.get(
  "/cameras",
  ah(async (req, res) => {
    const { locationId } = req.query;
    const params = [];
    let where = "";
    if (locationId) { params.push(locationId); where = "WHERE location_id = $1"; }
    const { rows } = await pool.query(`SELECT * FROM cameras ${where} ORDER BY id`, params);
    res.json(rows);
  })
);

module.exports = router;
