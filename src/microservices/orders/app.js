const createServiceApp = require("../shared/create-service-app");
const orderRoutes = require("../../routes/orders.routes");

module.exports = createServiceApp("order-service", (app) => {
  app.use("/api/orders", orderRoutes);
});
