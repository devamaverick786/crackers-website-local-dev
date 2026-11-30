const startService = require("../shared/start-service");

startService({ app: require("./app"), name: "catalog" }).catch((error) => {
  console.error("Catalog service startup failed:", error.message);
  process.exit(1);
});
