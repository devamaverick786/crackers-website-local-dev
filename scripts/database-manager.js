require("dotenv").config();

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const mode = process.argv[2];
if (!["setup", "split"].includes(mode)) {
  console.error("Usage: node scripts/database-manager.js <setup|split>");
  process.exit(2);
}

const root = path.resolve(__dirname, "..");
const envPath = path.join(root, ".env");
const adminDatabase = process.env.POSTGRES_ADMIN_DATABASE || "postgres";
const adminConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: adminDatabase,
  connectionTimeoutMillis: 5000,
};

const serviceDefinitions = [
  { key: "IDENTITY", name: "identity", databaseDefault: "crackers_identity_db", userDefault: "crackers_identity_user", schema: "identity_schema.sql", tables: ["users", "user_addresses"] },
  { key: "CATALOG", name: "catalog", databaseDefault: "crackers_catalog_db", userDefault: "crackers_catalog_user", schema: "catalog_schema.sql", tables: ["categories", "hero_slides", "products"] },
  { key: "ORDERS", name: "orders", databaseDefault: "crackers_orders_db", userDefault: "crackers_orders_user", schema: "orders_schema.sql", tables: ["orders", "order_items"] },
];

function quoteIdentifier(value) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
    throw new Error(`Unsafe PostgreSQL identifier: ${value}`);
  }
  return `"${value}"`;
}

function quoteLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function generateSecret() {
  return crypto.randomBytes(36).toString("base64url");
}

function needsGeneratedSecret(value) {
  return !String(value || "").trim() || /^(generate_on_db_setup|replace_with_.+|change_me)$/i.test(String(value).trim());
}

function appendOrReplaceEnv(content, values) {
  const lines = content.split(/\r?\n/);
  for (const [key, value] of Object.entries(values)) {
    const index = lines.findIndex((line) => line.trimStart().startsWith(`${key}=`));
    if (index >= 0) lines[index] = `${key}=${value}`;
    else lines.push(`${key}=${value}`);
  }
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  return lines.join(newline).replace(/(?:\r?\n)+$/, "") + newline;
}

function getServiceSettings() {
  const settings = serviceDefinitions.map((service) => {
    const database = process.env[`${service.key}_DB_DATABASE`] || service.databaseDefault;
    const user = process.env[`${service.key}_DB_USER`] || service.userDefault;
    const passwordKey = `${service.key}_DB_PASSWORD`;
    const password = needsGeneratedSecret(process.env[passwordKey])
      ? generateSecret()
      : process.env[passwordKey];
    quoteIdentifier(database);
    quoteIdentifier(user);
    return { ...service, database, user, password, passwordKey };
  });

  const values = { SERVICE_INTERNAL_TOKEN: needsGeneratedSecret(process.env.SERVICE_INTERNAL_TOKEN)
    ? generateSecret()
    : process.env.SERVICE_INTERNAL_TOKEN };
  for (const service of settings) {
    values[`${service.key}_DB_DATABASE`] = service.database;
    values[`${service.key}_DB_USER`] = service.user;
    values[service.passwordKey] = service.password;
  }
  values.JWT_SECRET = needsGeneratedSecret(process.env.JWT_SECRET)
    ? generateSecret()
    : process.env.JWT_SECRET;
  return { settings, values };
}

async function copyTable(source, target, table) {
  const tableName = quoteIdentifier(table);
  const sourceResult = await source.query(`SELECT * FROM public.${tableName} ORDER BY id`);
  const columns = sourceResult.fields.map((field) => field.name);
  if (sourceResult.rows.length === 0) return 0;

  const columnList = columns.map(quoteIdentifier).join(", ");
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
  const insertSql = `INSERT INTO public.${tableName} (${columnList}) VALUES (${placeholders})`;
  for (const row of sourceResult.rows) {
    await target.query(insertSql, columns.map((column) => row[column]));
  }
  return sourceResult.rows.length;
}

async function resetSequence(client, table) {
  const tablePath = `public.${table}`;
  await client.query(
    `SELECT setval(pg_get_serial_sequence($1, 'id'), GREATEST(COALESCE(MAX(id), 1), 1), COUNT(*) > 0)
     FROM public.${quoteIdentifier(table)}`,
    [tablePath]
  );
}

async function checkSourceSchema(client) {
  const expected = serviceDefinitions.flatMap((service) => service.tables);
  const result = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[])",
    [expected]
  );
  const found = new Set(result.rows.map((row) => row.table_name));
  const missing = expected.filter((table) => !found.has(table));
  if (missing.length) throw new Error(`Source database is missing tables: ${missing.join(", ")}`);
}

async function main() {
  if (!adminConfig.user || !adminConfig.password) {
    throw new Error("Set DB_USER and DB_PASSWORD in .env to the local PostgreSQL setup/admin account.");
  }
  if (mode === "split" && !process.env.DB_DATABASE) {
    throw new Error("Set DB_DATABASE in .env to the existing database to migrate (usually crackers_db).");
  }

  const { settings, values } = getServiceSettings();
  const targetNames = settings.map((service) => service.database);
  if (new Set(targetNames).size !== targetNames.length) {
    throw new Error("Each service must have a different database name.");
  }
  if (mode === "split" && targetNames.includes(process.env.DB_DATABASE)) {
    throw new Error("The source database name cannot also be a service database name.");
  }

  const admin = new Client(adminConfig);
  let source;
  const createdDatabases = [];
  const createdRoles = [];
  const targetClients = [];

  try {
    await admin.connect();

    if (mode === "split") {
      source = new Client({ ...adminConfig, database: process.env.DB_DATABASE });
      await source.connect();
      await checkSourceSchema(source);
    }

    const databaseCheck = await admin.query(
      "SELECT datname FROM pg_database WHERE datname = ANY($1::text[])",
      [targetNames]
    );
    if (databaseCheck.rows.length) {
      throw new Error(`Target database already exists (${databaseCheck.rows.map((row) => row.datname).join(", ")}). No existing database was changed. Choose new target names or inspect the previous setup.`);
    }

    const users = settings.map((service) => service.user);
    const roleCheck = await admin.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1::text[])", [users]);
    if (roleCheck.rows.length) {
      throw new Error(`Target database role already exists (${roleCheck.rows.map((row) => row.rolname).join(", ")}). No roles or databases were changed.`);
    }

    if (fs.existsSync(envPath)) {
      const backupPath = path.join(root, ".env.before-service-databases");
      if (!fs.existsSync(backupPath)) fs.copyFileSync(envPath, backupPath);
      fs.writeFileSync(envPath, appendOrReplaceEnv(fs.readFileSync(envPath, "utf8"), values), "utf8");
    } else {
      throw new Error(".env was not found. Copy .env.example to .env and set the PostgreSQL admin password first.");
    }

    Object.assign(process.env, values);

    for (const service of settings) {
      await admin.query(`CREATE ROLE ${quoteIdentifier(service.user)} LOGIN ENCRYPTED PASSWORD ${quoteLiteral(service.password)}`);
      createdRoles.push(service.user);
      await admin.query(`CREATE DATABASE ${quoteIdentifier(service.database)} OWNER ${quoteIdentifier(service.user)}`);
      createdDatabases.push(service.database);
      await admin.query(`REVOKE CONNECT ON DATABASE ${quoteIdentifier(service.database)} FROM PUBLIC`);
      await admin.query(`GRANT CONNECT, TEMPORARY ON DATABASE ${quoteIdentifier(service.database)} TO ${quoteIdentifier(service.user)}`);

      const target = new Client({
        host: adminConfig.host,
        port: adminConfig.port,
        user: service.user,
        password: service.password,
        database: service.database,
        connectionTimeoutMillis: 5000,
      });
      targetClients.push(target);
      await target.connect();
      await target.query("BEGIN");
      try {
        const schemaFile = path.join(root, "docs", "database", service.schema);
        await target.query(fs.readFileSync(schemaFile, "utf8"));
        const counts = {};
        if (mode === "split") {
          for (const table of service.tables) counts[table] = await copyTable(source, target, table);
        }
        for (const table of service.tables) await resetSequence(target, table);
        await target.query("COMMIT");
        console.log(`${service.name} database ${service.database} ready${mode === "split" ? `; copied ${Object.entries(counts).map(([table, count]) => `${table}=${count}`).join(", ")}` : ""}`);
      } catch (error) {
        await target.query("ROLLBACK");
        throw error;
      }
      await target.end();
      targetClients.pop();
    }

    console.log(mode === "split"
      ? "Data copied into the three service databases. The original database was left unchanged as a rollback copy."
      : "Empty service databases created. No product, user, or order data was copied.");
    console.log("Generated service passwords and internal token were saved in the ignored local .env file.");
  } catch (error) {
    for (const target of targetClients) {
      try { await target.end(); } catch (closeError) { /* connection may not have opened */ }
    }
    for (const database of [...createdDatabases].reverse()) {
      try { await admin.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(database)}`); } catch (dropError) {
        console.error(`Could not remove incomplete new database ${database}: ${dropError.message}`);
      }
    }
    for (const role of [...createdRoles].reverse()) {
      try { await admin.query(`DROP ROLE IF EXISTS ${quoteIdentifier(role)}`); } catch (dropError) {
        console.error(`Could not remove incomplete new role ${role}: ${dropError.message}`);
      }
    }
    throw error;
  } finally {
    if (source) await source.end().catch(() => {});
    await admin.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`Database ${mode} failed: ${error.message}`);
  process.exitCode = 1;
});
