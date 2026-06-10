require("dotenv").config();
const express = require("express");
const { initLogger, Log } = require("logging_middleware");
const routes = require("./routes");

const PORT = process.env.PORT || 3001;
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;

if (!ACCESS_TOKEN) {
  process.stderr.write("[Server] ERROR: ACCESS_TOKEN not set.\n");
  process.exit(1);
}

// Initialise the logging middleware with the access token
initLogger({ accessToken: ACCESS_TOKEN });

const app = express();
app.use(express.json());

// Log every incoming request (max 48 chars)
app.use(async (req, _res, next) => {
  await Log("backend", "info", "middleware", `${req.method} ${req.path}`);
  next();
});

// Mount routes
app.use("/", routes);

// 404 handler
app.use(async (req, res) => {
  await Log("backend", "warn", "route", `404: ${req.method} ${req.path}`);
  res.status(404).json({ success: false, error: "Route not found" });
});

// Global error handler
app.use(async (err, _req, res, _next) => {
  await Log("backend", "fatal", "middleware", `Server error: ${err.message}`.slice(0, 48));
  res.status(500).json({ success: false, error: "Internal server error" });
});

app.listen(PORT, async () => {
  await Log("backend", "info", "config", `Scheduler running on port ${PORT}`);
});
