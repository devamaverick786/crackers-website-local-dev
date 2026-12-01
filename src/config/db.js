const { Pool } = require("pg");
const appConfig = require("./app.config");

const SERVICE_DATABASES = {
  identity: "IDENTITY_DB",
  catalog: "CATALOG_DB",
  orders: "ORDERS_DB",
};

function buildPoolConfig() {
  const serviceName = String(process.env.SERVICE_NAME || "").trim().toLowerCase();
  const servicePrefix = SERVICE_DATABASES[serviceName];
  if (!servicePrefix) {
    throw new Error("SERVICE_NAME must be identity, catalog, or orders before opening a service database.");
  }

  const database = process.env[`${servicePrefix}_DATABASE`];
  const user = process.env[`${servicePrefix}_USER`];
  const password = process.env[`${servicePrefix}_PASSWORD`];
  const missing = [
    [`${servicePrefix}_DATABASE`, database],
    [`${servicePrefix}_USER`, user],
    [`${servicePrefix}_PASSWORD`, password],
  ].filter(([, value]) => !String(value || "").trim()).map(([key]) => key);
  if (missing.length) {
    throw new Error(`Missing service database settings: ${missing.join(", ")}`);
  }

  const max = appConfig.parseInteger(process.env.DB_POOL_MAX, 20);
  const idleTimeoutMillis = appConfig.parseInteger(process.env.DB_IDLE_TIMEOUT_MS, 30000);
  const connectionTimeoutMillis = appConfig.parseInteger(process.env.DB_CONNECTION_TIMEOUT_MS, 5000);

  const poolConfig = {
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    user,
    host: process.env.DB_HOST || "localhost",
    database,
    password,
    port: appConfig.parseInteger(process.env.DB_PORT, 5432),
  };

  return poolConfig;
}

const pool = new Pool(buildPoolConfig());

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

module.exports = pool;
