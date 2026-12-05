/**
 * Verifies "Authorization: Bearer <token>" and sets req.user = { id }.
 * Returns 401 otherwise. Routes listed in PUBLIC_ROUTES skip the check.
 * Paths are relative to the /api mount (req.path inside app.use("/api", ...)).
 */

const { verifyToken } = require("../utils/token");

// The one place to review which routes are open without a token.
const PUBLIC_ROUTES = [
  ["POST", "/auth/signup"],
  ["POST", "/auth/login"],
  ["GET", "/config"],
  ["GET", "/users/username-available"],
  // Used by people who aren't (or are no longer) logged in:
  ["POST", "/auth/logout"],
  ["POST", "/auth/forgot-password"],
  ["POST", "/auth/reset-password"],
];

function isPublic(req) {
  return PUBLIC_ROUTES.some(([method, path]) => method === req.method && path === req.path);
}

function unauthorized(res) {
  return res.status(401).json({ error: "Log in to continue." });
}

function requireAuth(req, res, next) {
  // CORS preflight requests never carry the token
  if (req.method === "OPTIONS" || isPublic(req)) return next();

  const [scheme, token, ...extra] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token || extra.length) return unauthorized(res);

  try {
    const payload = verifyToken(token);
    if (!payload.id) return unauthorized(res);
    req.user = { id: String(payload.id) };
    return next();
  } catch (error) {
    // A fake or expired token is the caller's problem (401).
    // Anything else, like a missing JWT_SECRET, is ours (500).
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return unauthorized(res);
    }
    return next(error);
  }
}

module.exports = requireAuth;
module.exports.PUBLIC_ROUTES = PUBLIC_ROUTES;