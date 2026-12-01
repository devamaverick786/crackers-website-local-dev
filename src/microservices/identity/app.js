const createServiceApp = require("../shared/create-service-app");
const authRoutes = require("../../routes/auth.routes");
const userRoutes = require("../../routes/user.routes");
const db = require("../../config/db");
const authenticateInternalService = require("../shared/internal-service.middleware");

module.exports = createServiceApp("identity-service", (app) => {
  app.get("/internal/users/:id", authenticateInternalService, async (req, res) => {
    const userId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: "Valid user id is required" });
    }
    try {
      const result = await db.query(
        "SELECT id, full_name, mobile, role FROM public.users WHERE id = $1 LIMIT 1",
        [userId]
      );
      if (!result.rows[0]) return res.status(404).json({ message: "User not found" });
      return res.json(result.rows[0]);
    } catch (error) {
      console.error("Internal identity lookup failed:", error.message);
      return res.status(500).json({ message: "Unable to look up user" });
    }
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/user", userRoutes);
});
