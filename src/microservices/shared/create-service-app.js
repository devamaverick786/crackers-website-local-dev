const express = require("express");
const cors = require("cors");
const appConfig = require("../../config/app.config");
const errorMiddleware = require("../../middleware/error.middleware");

function corsOptionsDelegate(req, callback) {
  const requestOrigin = String(req.header("Origin") || "").trim();
  const hasAllowedOrigins = appConfig.corsAllowedOrigins.length > 0;
  const allowOrigin = !requestOrigin || appConfig.corsAllowAll ||
    (hasAllowedOrigins && appConfig.corsAllowedOrigins.includes(requestOrigin));

  callback(null, {
    origin: allowOrigin ? (requestOrigin || true) : false,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
}

function createServiceApp(serviceName, configureRoutes) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors(corsOptionsDelegate));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  app.get("/health", (req, res) => {
    res.json({ status: "ok", service: serviceName, time: new Date().toISOString() });
  });

  configureRoutes(app);

  app.use((req, res) => res.status(404).json({ message: "Route not found" }));
  app.use(errorMiddleware);
  return app;
}

module.exports = createServiceApp;
