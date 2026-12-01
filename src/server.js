require("dotenv").config();

const { fork } = require("child_process");
const path = require("path");

const rootDirectory = path.resolve(__dirname, "..");
const port = (key, fallback) => {
  const parsed = Number.parseInt(process.env[key] || String(fallback), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${key} must be a valid TCP port.`);
  }
  return parsed;
};

const gatewayPort = port("PORT", 3000);
const definitions = [
  { name: "identity", file: "identity/server.js", port: port("IDENTITY_SERVICE_PORT", 3101) },
  { name: "catalog", file: "catalog/server.js", port: port("CATALOG_SERVICE_PORT", 3102) },
  { name: "orders", file: "orders/server.js", port: port("ORDER_SERVICE_PORT", 3103) },
  { name: "gateway", file: "gateway/server.js", port: gatewayPort },
];

if (new Set(definitions.map((service) => service.port)).size !== definitions.length) {
  throw new Error("Gateway and microservice ports must all be different.");
}

const children = [];
let stopping = false;

function stopAll(exitCode = 0) {
  if (stopping) return;
  stopping = true;

  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  }

  const forceExit = setTimeout(() => process.exit(exitCode), 5000);
  forceExit.unref();
  Promise.all(children.map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once("exit", resolve);
  }))).then(() => {
    clearTimeout(forceExit);
    process.exit(exitCode);
  });
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

function launch(service) {
  const child = fork(path.join(__dirname, "microservices", service.file), [], {
    cwd: rootDirectory,
    env: { ...process.env, PORT: String(service.port), SERVICE_NAME: service.name },
    stdio: "inherit",
  });
  children.push(child);

  child.on("error", (error) => {
    console.error(`${service.name} process failed:`, error.message);
    stopAll(1);
  });
  child.on("exit", (code, signal) => {
    if (!stopping) {
      console.error(`${service.name} stopped unexpectedly (code=${code}, signal=${signal || "none"}).`);
      stopAll(code || 1);
    }
  });
  return child;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForHealth(service) {
  const healthPath = service.name === "gateway" ? "/api/health" : "/health";
  const url = `http://127.0.0.1:${service.port}${healthPath}`;
  for (let attempt = 0; attempt < 60 && !stopping; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch (error) {
      // Services can need a few seconds to connect to PostgreSQL and bind their ports.
    }
    await wait(500);
  }
  throw new Error(`${service.name} did not become healthy at ${url}. Check PostgreSQL and the service logs.`);
}

async function start() {
  try {
    const required = ["JWT_SECRET", "SERVICE_INTERNAL_TOKEN"];
    const missing = required.filter((key) => !String(process.env[key] || "").trim());
    if (missing.length) throw new Error(`Missing required environment values: ${missing.join(", ")}`);

    for (const service of definitions) launch(service);
    for (const service of definitions) await waitForHealth(service);
    if (!stopping) {
      console.log("All 3 application services and the gateway are healthy.");
      console.log(`Open the website at http://localhost:${gatewayPort}`);
      console.log(`Gateway health details: http://localhost:${gatewayPort}/api/health`);
    }
  } catch (error) {
    console.error("Microservices startup failed:", error.message);
    stopAll(1);
  }
}

start();
