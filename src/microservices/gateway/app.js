const express = require("express");
const cors = require("cors");
const http = require("http");
const appConfig = require("../../config/app.config");

const app = express();
app.disable("x-powered-by");

const ports = {
  identity: Number.parseInt(process.env.IDENTITY_SERVICE_PORT || "3101", 10),
  catalog: Number.parseInt(process.env.CATALOG_SERVICE_PORT || "3102", 10),
  orders: Number.parseInt(process.env.ORDER_SERVICE_PORT || "3103", 10),
};

function corsOptionsDelegate(req, callback) {
  const origin = String(req.header("Origin") || "").trim();
  const allowed = !origin || appConfig.corsAllowAll || appConfig.corsAllowedOrigins.includes(origin);
  callback(null, {
    origin: allowed ? (origin || true) : false,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
}

app.use(cors(corsOptionsDelegate));

function requestService(port, pathname, headers = {}, method = "GET", body) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1",
      port,
      path: pathname,
      method,
      headers,
      timeout: 5000,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({
        statusCode: response.statusCode || 502,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    request.on("timeout", () => request.destroy(new Error("Service request timed out")));
    request.on("error", reject);
    if (body) request.write(body);
    request.end();
  });
}

function proxyApiRequest(req, res) {
  const pathname = String(req.originalUrl || req.url || "").split("?", 1)[0];
  let port;
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/") ||
      pathname === "/api/user" || pathname.startsWith("/api/user/")) {
    port = ports.identity;
  } else if (pathname === "/api/orders" || pathname.startsWith("/api/orders/")) {
    port = ports.orders;
  } else if (["/api/products", "/api/categories", "/api/hero"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )) {
    port = ports.catalog;
  }

  if (!port) {
    return res.status(404).json({ message: "API route not found" });
  }

  const publicHost = String(req.headers.host || `localhost:${appConfig.port}`).trim();
  const headers = {
    ...req.headers,
    host: `127.0.0.1:${port}`,
    "x-forwarded-host": publicHost,
    "x-forwarded-proto": req.protocol || "http",
  };
  const upstream = http.request({
    host: "127.0.0.1",
    port,
    path: req.originalUrl || req.url,
    method: req.method,
    headers,
  }, (upstreamResponse) => {
    res.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(res);
  });

  upstream.on("error", (error) => {
    console.error("API gateway upstream error:", error.message);
    if (!res.headersSent) {
      res.status(502).json({ message: "A required application service is unavailable" });
    } else {
      res.destroy(error);
    }
  });
  req.on("aborted", () => upstream.destroy());
  req.pipe(upstream);
}

app.get("/api/health", async (req, res) => {
  const services = {};
  await Promise.all(Object.entries(ports).map(async ([name, port]) => {
    try {
      const result = await requestService(port, "/health");
      services[name] = result.statusCode === 200
        ? JSON.parse(result.body)
        : { status: "unavailable" };
    } catch (error) {
      services[name] = { status: "unavailable", message: error.message };
    }
  }));

  const healthy = Object.values(services).every((service) => service.status === "ok");
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    service: "crackers-api-gateway",
    time: new Date().toISOString(),
    services,
  });
});

async function requireAdminPage(req, res, next) {
  try {
    const session = await requestService(ports.identity, "/api/auth/session", {
      cookie: req.headers.cookie || "",
      authorization: req.headers.authorization || "",
      accept: "application/json",
    });
    if (session.statusCode !== 200) {
      return res.redirect(`/login.html?returnUrl=${encodeURIComponent(req.originalUrl)}`);
    }

    const payload = JSON.parse(session.body || "{}");
    if (payload.authenticated && payload.user?.role === "admin") return next();
    return res.redirect("/");
  } catch (error) {
    console.error("Admin page identity check failed:", error.message);
    return res.status(503).send("Identity service is unavailable. Please try again shortly.");
  }
}

if (appConfig.serveStatic) {
  app.use("/admin", requireAdminPage, express.static(appConfig.adminDir));
  app.use(express.static(appConfig.publicDir));
}

app.use("/uploads", express.static(appConfig.uploadDir));
app.use("/api", proxyApiRequest);

if (!appConfig.serveStatic) {
  app.get("/", (req, res) => res.json({
    message: "Crackers API gateway is running",
    health: "/api/health",
  }));
}

app.use((req, res) => res.status(404).json({ message: "Route not found" }));

module.exports = app;
