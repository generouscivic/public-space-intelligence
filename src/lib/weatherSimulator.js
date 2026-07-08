const { pool } = require("../db");
const logger = require("./logger");

const OPTIONS = [
  { condition: "Clear", temp_c: 22, visibility: "Good", note: "Clear, mild conditions — no significant correlation with incident volume." },
  { condition: "Clear Night", temp_c: 18, visibility: "Good", note: "Clear evenings historically see the highest noise and crowd-gathering volume." },
  { condition: "Rain", temp_c: 14, visibility: "Reduced", note: "Rain correlates with fewer crowd gatherings but more speeding incidents." },
  { condition: "Fog", temp_c: 11, visibility: "Poor", note: "Poor visibility increases estimated patrol response time by roughly 15%." },
  { condition: "Snow", temp_c: -3, visibility: "Poor", note: "Snow correlates with reduced after-hours activity but higher maintenance calls." },
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function tick() {
  try {
    const w = pick(OPTIONS);
    await pool.query(
      "INSERT INTO weather (condition, temp_c, visibility, note) VALUES ($1,$2,$3,$4)",
      [w.condition, w.temp_c, w.visibility, w.note]
    );
  } catch (err) {
    logger.error("weather-sim", "tick failed:", err.message);
  }
}

function startWeatherSimulator() {
  tick();
  setInterval(tick, 10 * 60 * 1000);
  logger.info("weather-sim", "started — refreshing every 10 minutes");
}

module.exports = { startWeatherSimulator };
