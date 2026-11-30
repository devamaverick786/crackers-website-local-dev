const createServiceApp = require("../shared/create-service-app");
const authRoutes = require("../../routes/auth.routes");
const userRoutes = require("../../routes/user.routes");

module.exports = createServiceApp("identity-service", (app) => {
  app.use("/api/auth", authRoutes);
  app.use("/api/user", userRoutes);
});
