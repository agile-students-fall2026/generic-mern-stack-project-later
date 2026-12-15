
/**
 * Mock auth routes (no real sessions or security yet).
 *
 * POST /api/auth/signup          { username, email, password }
 * POST /api/auth/login           { email, password }  (email can also be a username)
 * POST /api/auth/logout
 */

const express = require("express");
const { body } = require("express-validator");

const { signup, login} = require("../logic/auth");
const validateRequest = require("../middleware/validateRequest");

const router = express.Router();

router.post(
  "/auth/signup",
  [
    body("username")
      .isString()
      .withMessage("Pick a username.")
      .bail()
      .trim()
      .notEmpty()
      .withMessage("Pick a username."),
    body("email")
      .isString()
      .withMessage("Enter your email.")
      .bail()
      .trim()
      .notEmpty()
      .withMessage("Enter your email.")
      .bail()
      .isEmail()
      .withMessage("Enter a valid email address."),
    body("password")
      .isString()
      .withMessage("Enter a password.")
      .bail()
      .notEmpty()
      .withMessage("Enter a password."),
    validateRequest,
  ],
    async (req, res) => {
    const { username, name, email, password } = req.body;

    const result = await signup({ username, name, email, password });

    if (!result.ok && result.reason === "username_taken") {
      return res.status(409).json({ error: result.error });
    }
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }

    // The middleware in app.js strips the password hash from the user.
    res.status(201).json({ token: result.token, user: result.user });
  }
);

router.post(
  "/auth/login",
  [
    body("email").custom((value, { req }) => {
      const identifier = value || req.body.usernameOrEmail;

      if (typeof identifier === "string" && identifier.trim() !== "") {
        return true;
      }

      throw new Error("Enter your username or email.");
    }),
    body("password")
      .isString()
      .withMessage("Enter your password.")
      .bail()
      .notEmpty()
      .withMessage("Enter your password."),
    validateRequest,
  ],
    async (req, res) => {
    const body = req.body;
    const identifier = body.email || body.usernameOrEmail;
    const { password } = body;

    const result = await login({ identifier, password });

    if (!result.ok) {
      return res.status(401).json({ error: "Wrong email or password." });
    }

    res.json({ token: result.token, user: result.user });
  }
);

router.post("/auth/logout", (req, res) => {
  // Nothing to clear until real sessions exist.
  res.json({ ok: true });
});


module.exports = router;
