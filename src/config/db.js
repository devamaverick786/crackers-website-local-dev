const { Pool } = require("pg");
const appConfig = require("./app.config");

function buildPoolConfig() {
  const max = appConfig.parseInteger(process.env.DB_POOL_MAX, 20);
  const idleTimeoutMillis = appConfig.parseInteger(process.env.DB_IDLE_TIMEOUT_MS, 30000);
  const connectionTimeoutMillis = appConfig.parseInteger(process.env.DB_CONNECTION_TIMEOUT_MS, 5000);

  const poolConfig = {
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    user: process.env.DB_USER,
    host: process.env.DB_HOST || "localhost",
    database: process.env.DB_DATABASE,
    password: process.env.DB_PASSWORD,
    port: appConfig.parseInteger(process.env.DB_PORT, 5432),
  };

  return poolConfig;
}

const pool = new Pool(buildPoolConfig());

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

module.exports = pool;
