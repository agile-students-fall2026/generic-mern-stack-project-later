/**
 * Auth logic. Signup and login use the Mongoose User model and return a JWT.
 * Routes turn each `reason` into an HTTP status code.
 */

const User = require("../models/User");
const { validateNewPassword, validateUsername } = require("./users");
const { signToken } = require("../utils/token");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalize(value) {
  return String(value).trim().toLowerCase();
}

/**
 * { ok: true, user, token }
 * { ok: false, reason: "invalid" | "email_taken" | "username_taken", error }
 */
async function signup({ username, name, email, password }) {
  const cleanUsername = normalize(username);
  const cleanEmail = normalize(email);

  const usernameProblem = validateUsername(cleanUsername);
  if (usernameProblem) {
    return { ok: false, reason: "invalid", error: usernameProblem };
  }
  if (!EMAIL_PATTERN.test(cleanEmail)) {
    return { ok: false, reason: "invalid", error: "Enter a valid email address." };
  }
  const passwordProblem = validateNewPassword(password);
  if (passwordProblem) {
    return { ok: false, reason: "invalid", error: passwordProblem };
  }

  if (await User.exists({ email: cleanEmail })) {
    return { ok: false, reason: "email_taken", error: "That email is already in use." };
  }
  if (await User.exists({ username: cleanUsername })) {
    return { ok: false, reason: "username_taken", error: "That username is taken." };
  }

  let user;
  try {
    user = await User.create({
      name: String(name || "").trim() || cleanUsername,
      username: cleanUsername,
      email: cleanEmail,
      password, // the model hashes it into passwordHash
      photoUrl: `https://picsum.photos/seed/${cleanUsername}/200`,
    });
  } catch (error) {
    // Two signups racing past the checks above: the unique index still catches it.
    if (error.code === 11000) {
      if (error.keyPattern?.username) {
        return { ok: false, reason: "username_taken", error: "That username is taken." };
      }
      return { ok: false, reason: "email_taken", error: "That email is already in use." };
    }
    throw error;
  }

  return { ok: true, user, token: signToken(user) };
}

/**
 * Accepts an email OR a username (the Login form has one box for both).
 * { ok: true, user, token } or { ok: false }
 */
async function login({ identifier, password }) {
  const wanted = normalize(identifier);
  const user = await User.findOne({
    $or: [{ email: wanted }, { username: wanted }],
  }).select("+passwordHash");

  if (!user || !(await user.checkPassword(password))) {
    return { ok: false };
  }
  return { ok: true, user, token: signToken(user) };
}


module.exports = { signup, login};