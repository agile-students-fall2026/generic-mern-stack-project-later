require("dotenv").config({ quiet: true });
const { signToken } = require("../../utils/token");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

/** Headers for a request made as the given user. Defaults to the demo user u_1. */
function authHeader(userId = "u_1") {
  return { Authorization: `Bearer ${signToken({ id: userId })}` };
}

module.exports = { authHeader };