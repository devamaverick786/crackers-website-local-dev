const jwt = require("jsonwebtoken");
const { AUTH_COOKIE_NAME } = require("../config/auth-cookie.config");

const ADMIN_ROLE_VALUES = new Set(["admin", "administrator", "superadmin", "super_admin"]);

function parseCookies(cookieHeader = "") {
  return String(cookieHeader || "")
    .split(";")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .reduce((acc, pair) => {
      const [rawKey, ...rest] = pair.split("=");
      if (!rawKey) return acc;
      try {
        acc[rawKey.trim()] = decodeURIComponent(rest.join("=").trim());
      } catch (error) {
        acc[rawKey.trim()] = rest.join("=").trim();
      }
      return acc;
    }, {});
}

function extractBearerToken(req) {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.toLowerCase().startsWith("bearer ")) return "";
  const token = authHeader.slice(7).trim();
  return ["", "undefined", "null"].includes(token.toLowerCase()) ? "" : token;
}

function getTokenFromRequest(req) {
  const bearerToken = extractBearerToken(req);
  if (bearerToken) return bearerToken;
  return String(parseCookies(req.headers.cookie)[AUTH_COOKIE_NAME] || "").trim();
}

function normalizeRole(roleValue) {
  return ADMIN_ROLE_VALUES.has(String(roleValue || "").trim().toLowerCase()) ? "admin" : "user";
}

function parseUserId(value) {
  const userId = Number.parseInt(String(value || ""), 10);
  return Number.isInteger(userId) && userId > 0 ? userId : 0;
}

async function getActiveUser(userId) {
  if (String(process.env.SERVICE_NAME || "").toLowerCase() === "identity") {
    const pool = require("../config/db");
    const result = await pool.query(
      "SELECT id, full_name, mobile, role FROM public.users WHERE id = $1 LIMIT 1",
      [userId]
    );
    return result.rows[0] || null;
  }

  const identityPort = Number.parseInt(process.env.IDENTITY_SERVICE_PORT || "3101", 10);
  const response = await fetch(`http://127.0.0.1:${identityPort}/internal/users/${userId}`, {
    headers: { "x-internal-service-token": process.env.SERVICE_INTERNAL_TOKEN || "" },
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Identity service returned ${response.status}`);
  return response.json();
}

function attachUserToRequest(req, dbUser) {
  const id = parseUserId(dbUser?.id);
  const role = normalizeRole(dbUser?.role);
  req.user = { id, role };
  req.userProfile = {
    id,
    full_name: dbUser?.full_name || "",
    mobile: dbUser?.mobile || "",
    role,
  };
}

async function authenticateToken(req, res, next) {
  const token = getTokenFromRequest(req);
  if (!token) return res.status(401).json({ message: "Access Denied" });

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    const message = error?.name === "TokenExpiredError" ? "Token expired" : "Invalid Token";
    return res.status(403).json({ message });
  }

  const userId = parseUserId(decoded?.id);
  if (!userId) return res.status(403).json({ message: "Invalid Token" });

  try {
    const dbUser = await getActiveUser(userId);
    if (!dbUser) return res.status(401).json({ message: "Account not found. Please login again" });
    attachUserToRequest(req, dbUser);
    return next();
  } catch (error) {
    console.error("Identity lookup failed:", error.message);
    return res.status(503).json({ message: "Identity service is unavailable" });
  }
}

async function optionalAuthenticateToken(req, res, next) {
  if (!getTokenFromRequest(req)) return next();
  return authenticateToken(req, res, next);
}

async function requireAdmin(req, res, next) {
  if (normalizeRole(req.userProfile?.role || req.user?.role) !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
}

function getLoginRedirect(req) {
  const returnUrl = encodeURIComponent(req.originalUrl || "/admin/admin-dashboard.html");
  return `/login.html?returnUrl=${returnUrl}`;
}

async function authenticateTokenForPage(req, res, next) {
  const token = getTokenFromRequest(req);
  if (!token) return res.redirect(getLoginRedirect(req));

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.redirect(getLoginRedirect(req));
  }

  const userId = parseUserId(decoded?.id);
  if (!userId) return res.redirect(getLoginRedirect(req));
  try {
    const dbUser = await getActiveUser(userId);
    if (!dbUser) return res.redirect(getLoginRedirect(req));
    attachUserToRequest(req, dbUser);
    return next();
  } catch (error) {
    console.error("Admin page identity lookup failed:", error.message);
    return res.status(503).send("Identity service is unavailable. Please try again shortly.");
  }
}

async function requireAdminForPage(req, res, next) {
  if (normalizeRole(req.userProfile?.role || req.user?.role) !== "admin") {
    return res.redirect("/");
  }
  return next();
}

module.exports = authenticateToken;
module.exports.authenticateToken = authenticateToken;
module.exports.optionalAuthenticateToken = optionalAuthenticateToken;
module.exports.requireAdmin = requireAdmin;
module.exports.authenticateTokenForPage = authenticateTokenForPage;
module.exports.requireAdminForPage = requireAdminForPage;
module.exports.getTokenFromRequest = getTokenFromRequest;
