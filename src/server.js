require("dotenv").config();

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const logger = require("./lib/logger");
const { auth } = require("./middleware/auth");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const { startSensorSimulator } = require("./lib/sensorSimulator");
const { startWeatherSimulator } = require("./lib/weatherSimulator");

const authRoutes = require("./routes/auth.routes");
const incidentsRoutes = require("./routes/incidents.routes");
const locationsRoutes = require("./routes/locations.routes");
const sensorsRoutes = require("./routes/sensors.routes");
const usersRoutes = require("./routes/users.routes");
const cctvRoutes = require("./routes/cctv.routes");
const broadcastsRoutes = require("./routes/broadcasts.routes");
const maintenanceRoutes = require("./routes/maintenance.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const patrolRoutes = require("./routes/patrol.routes");
const weatherRoutes = require("./routes/weather.routes");
const aiRoutes = require("./routes/ai.routes");

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

// Public
app.use("/api/auth", authRoutes);

// Protected — every route below requires a valid JWT.
app.use("/api/incidents", auth, incidentsRoutes);
app.use("/api/locations", auth, locationsRoutes);
app.use("/api/sensors", auth, sensorsRoutes);
app.use("/api/users", auth, usersRoutes);
app.use("/api/cctv", auth, cctvRoutes);
app.use("/api/broadcasts", auth, broadcastsRoutes);
app.use("/api/maintenance", auth, maintenanceRoutes);
app.use("/api/analytics", auth, analyticsRoutes);
app.use("/api/patrol", auth, patrolRoutes);
app.use("/api/weather", auth, weatherRoutes);
app.use("/api/ai", auth, aiRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;

if (!process.env.JWT_SECRET) {
  logger.warn("server", "JWT_SECRET is not set — set it in your .env before running in production.");
}

app.listen(PORT, () => {
  logger.info("server", `Public Space Intelligence API listening on port ${PORT}`);
  startSensorSimulator();
  startWeatherSimulator();
});

module.exports = app;
