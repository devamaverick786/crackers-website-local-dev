const startService = require("../shared/start-service");

startService({ app: require("./app"), name: "identity" }).catch((error) => {
  console.error("Identity service startup failed:", error.message);
  process.exit(1);
});
