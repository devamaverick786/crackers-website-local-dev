require("dotenv").config();

function ensureRequiredEnv() {
  const required = ["JWT_SECRET", "DB_DATABASE", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((key) => !String(process.env[key] || "").trim());

  if (missing.length > 0) {
    throw new Error(`Missing required environment values: ${missing.join(", ")}`);
  }
}

async function bootstrap() {
  try {
    ensureRequiredEnv();

    const appConfig = require("./config/app.config");
    const pool = require("./config/db");
    const app = require("./app");

    // Do not report a running website until the local PostgreSQL connection works.
    await pool.query("SELECT 1");
    console.log("PostgreSQL connected");

    app.listen(appConfig.port, "127.0.0.1", () => {
      console.log(`Website running at http://localhost:${appConfig.port}`);
    });
  } catch (error) {
    console.error("Failed to start the local website:", error.message);
    process.exitCode = 1;
  }
}

bootstrap();
