const crypto = require("crypto");

function authenticateInternalService(req, res, next) {
  const expected = Buffer.from(String(process.env.SERVICE_INTERNAL_TOKEN || ""));
  const received = Buffer.from(String(req.headers["x-internal-service-token"] || ""));
  const valid = expected.length > 0 && expected.length === received.length &&
    crypto.timingSafeEqual(expected, received);

  if (!valid) return res.status(403).json({ message: "Internal service authentication required" });
  return next();
}

module.exports = authenticateInternalService;
