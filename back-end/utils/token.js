/**
 * Signs and verifies JWTs. The payload is just { id }, the user's string id.
 ** #227 (auth middleware) can reuse verifyToken.
 */

const jwt = require("jsonwebtoken");

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is missing. Set it in back-end/.env.");
  return secret;
}

function signToken(user) {
  return jwt.sign({ id: String(user.id) }, getSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "30d",
  });
}

/** Returns the payload, or throws if the token is fake or expired. */
function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

module.exports = { signToken, verifyToken };