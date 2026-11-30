const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const appConfig = require("../../config/app.config");
const createServiceApp = require("../shared/create-service-app");
const createProductRoutes = require("../../routes/products.routes");
const categoryRoutes = require("../../routes/categories.routes");
const createHeroRoutes = require("../../routes/hero.routes");

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml", "image/avif"]);
const videoMimeTypes = new Set(["video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-matroska"]);
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".avif"]);
const videoExtensions = new Set([".mp4", ".webm", ".ogv", ".ogg", ".mov", ".mkv"]);

if (!fs.existsSync(appConfig.uploadDir)) {
  fs.mkdirSync(appConfig.uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, appConfig.uploadDir);
  },
  filename(req, file, callback) {
    callback(null, `${Date.now()}-${path.basename(file.originalname)}`);
  },
});

function fileFilter(req, file, callback) {
  const field = String(file.fieldname || "").trim().toLowerCase();
  const mime = String(file.mimetype || "").trim().toLowerCase();
  const extension = path.extname(file.originalname || "").toLowerCase();
  const allowed = field === "image"
    ? imageMimeTypes.has(mime) || imageExtensions.has(extension)
    : field === "video" && (videoMimeTypes.has(mime) || videoExtensions.has(extension));

  if (allowed) return callback(null, true);
  const error = new Error(field === "image"
    ? "Invalid image format. Allowed: jpg, jpeg, png, webp, gif, svg, avif."
    : field === "video"
      ? "Invalid video format. Allowed: mp4, webm, ogg, mov, mkv."
      : `Unsupported upload field: ${field || "unknown"}`);
  error.status = 400;
  callback(error);
}

const upload = multer({
  storage,
  limits: { fileSize: Math.max(1, appConfig.uploadFileMaxMb) * 1024 * 1024 },
  fileFilter,
});

module.exports = createServiceApp("catalog-service", (app) => {
  app.use("/api/products", createProductRoutes(upload));
  app.use("/api/categories", categoryRoutes);
  app.use("/api/hero", createHeroRoutes(upload));
});
