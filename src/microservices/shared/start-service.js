require("dotenv").config();

async function startService({ app, name }) {
  const servicePrefix = { identity: "IDENTITY_DB", catalog: "CATALOG_DB", orders: "ORDERS_DB" }[process.env.SERVICE_NAME];
  const required = ["JWT_SECRET", "SERVICE_INTERNAL_TOKEN", "DB_HOST", "DB_PORT"];
  if (servicePrefix) {
    required.push(`${servicePrefix}_DATABASE`, `${servicePrefix}_USER`, `${servicePrefix}_PASSWORD`);
  }
  const missing = required.filter((key) => !String(process.env[key] || "").trim());
  if (missing.length) {
    throw new Error(`Missing required environment values: ${missing.join(", ")}`);
  }

  const pool = require("../../config/db");
  const appConfig = require("../../config/app.config");
  await pool.query("SELECT 1");

  const server = app.listen(appConfig.port, "127.0.0.1", () => {
    console.log(`${name} service ready at http://127.0.0.1:${appConfig.port}`);
  });

  server.on("error", (error) => {
    console.error(`${name} service failed to listen:`, error.message);
    process.exitCode = 1;
  });
}

module.exports = startService;
