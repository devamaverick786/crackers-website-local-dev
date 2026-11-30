const startService = require("../shared/start-service");

startService({ app: require("./app"), name: "orders" }).catch((error) => {
  console.error("Order service startup failed:", error.message);
  process.exit(1);
});
