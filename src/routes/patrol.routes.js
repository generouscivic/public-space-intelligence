const express = require("express");
const { pool } = require("../db");
const { ah } = require("../middleware/errorHandler");
const ai = require("../lib/ai");

const router = express.Router();

router.get(
  "/heatmap",
  ah(async (req, res) => {
    const locRes = await pool.query("SELECT * FROM locations");
    const results = [];
    for (const loc of locRes.rows) {
      const intel = await ai.locationIntel(loc.id);
      results.push({
        locationId: loc.id,
        name: loc.name,
        mapX: Number(loc.map_x),
        mapY: Number(loc.map_y),
        count90: intel.count90,
        peak: intel.peak,
        pattern: intel.pattern,
      });
    }
    results.sort((a, b) => b.count90 - a.count90);

    // Persist a snapshot of the top 5 for an auditable recommendation history.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM patrol_recommendations");
      let rank = 1;
      for (const r of results.slice(0, 5)) {
        await client.query(
          "INSERT INTO patrol_recommendations (location_id, rank, incident_count_90d, peak_window) VALUES ($1,$2,$3,$4)",
          [r.locationId, rank, r.count90, r.peak]
        );
        rank++;
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    res.json(results);
  })
);

module.exports = router;
