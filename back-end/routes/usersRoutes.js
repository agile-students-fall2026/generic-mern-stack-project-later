
/**
 * PATCH /api/users/me/password
 *
 * Body: { currentPassword: "password123", newPassword: "newpass123" }
 *
 * There is no user id in the URL or the body. "me" is always the demo
 * current user (u_1) until real login exists.
 */

const express = require("express");
const { body, query } = require("express-validator");
const User = require("../models/User");
const { categories } = require("../data/demoData");

const {
  changePassword,
  validateUsername,
} = require("../logic/users");

const validateRequest = require("../middleware/validateRequest");

const { getUserProfile, updateProfile } = require("../logic/profiles");

const { searchNonFriends } = require("../logic/friendQueries");

const MAX_PHOTO_LENGTH = 100000; // characters; the JSON body limit is about the same size
const CATEGORY_IDS = categories.map((category) => category.id);

const router = express.Router();

async function sendProfile(userId, res) {
  const profile = await getUserProfile(userId);
  if (!profile) return res.status(404).json({ error: "User not found." });
  return res.json(profile);
}

// Literal paths must precede /users/:id so availability is not a profile ID.
router.get(
  "/users/username-available",
  [
    query("username")
      .isString()
      .withMessage("Pick a username.")
      .bail()
      .custom((value) => {
        const problem = validateUsername(value);
        if (problem) throw new Error(problem);
        return true;
      }),
    validateRequest,
  ],
  async (req, res) => {
    const wanted = String(req.query.username).trim().toLowerCase();
    const taken = await User.exists({ username: wanted });
    res.json({ available: !taken });
  }
);

router.get("/users/search", async (req, res) => {
  // Same guard as /friends: Express 5 turns ?q=a&q=b into an array
  const q = typeof req.query.q === "string" ? req.query.q : "";
  res.json(await searchNonFriends(req.user.id, q));
});

router.get("/users/me", (req, res) => sendProfile(req.user.id, res));
router.get("/users/:id", (req, res) => sendProfile(req.params.id, res));

router.patch(
  "/users/me",
  [
    body("name")
      .optional()
      .isString().withMessage("Enter a name.").bail()
      .trim()
      .notEmpty().withMessage("Enter a name."),
    body("username")
      .optional()
      .isString().withMessage("Enter a username.").bail()
      .custom((value) => {
        const problem = validateUsername(value);
        if (problem) throw new Error(problem);
        return true;
      }),
    body("photoUrl")
      .optional()
      .isString().withMessage("Photo URL must be a string.").bail()
      .isLength({ max: MAX_PHOTO_LENGTH }).withMessage("That photo is too large."),
    body("interests")
      .optional()
      .isArray().withMessage("Interests must be a list.").bail()
      .custom((ids) => ids.every((id) => CATEGORY_IDS.includes(id)))
      .withMessage("Pick interests from the list."),
    body("discoverability")
      .optional()
      .isIn(User.DISCOVERABILITY).withMessage("Pick who can find you from the list."),
    validateRequest,
  ],
  async (req, res) => {
    // Only these fields can change, whatever else the body contains.
    const { name, username, photoUrl, interests, discoverability } = req.body ?? {};
    const result = await updateProfile(req.user.id, { name, username, photoUrl, interests, discoverability });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.profile);
  }
);

router.patch(
  "/users/me/password",
  [
    body("currentPassword")
      .isString()
      .withMessage("Enter your current password.")
      .bail()
      .notEmpty()
      .withMessage("Enter your current password."),
    body("newPassword")
      .isString()
      .withMessage("Enter a new password.")
      .bail()
      .notEmpty()
      .withMessage("Enter a new password."),
    validateRequest,
  ],
  (req, res) => {
    const { currentPassword, newPassword } = req.body;

    const result = changePassword({ currentPassword, newPassword });

    if (!result.ok && result.reason === "missing_user") {
      return res.status(404).json({ error: "We could not find your account." });
    }
    if (!result.ok && result.reason === "wrong_password") {
      return res.status(401).json({ error: "Your current password is wrong." });
    }
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }

    // Never send the password back.
    res.json({ ok: true });
  }
);

module.exports = router;
