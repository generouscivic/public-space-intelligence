const logger = require("../lib/logger");

// Wrap an async route handler so rejected promises reach errorHandler.
function ah(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

function notFound(req, res) {
  res.status(404).json({ error: "Not found" });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  logger.error("http", req.method, req.originalUrl, "-", err.message);
  const status = err.status || 500;
  const body = { error: err.message || "Internal server error" };
  if (process.env.NODE_ENV !== "production" && err.stack) body.stack = err.stack;
  res.status(status).json(body);
}

module.exports = { ah, notFound, errorHandler };
