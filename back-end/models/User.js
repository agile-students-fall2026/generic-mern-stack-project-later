/**
 * Mongoose User model.
 * - username/email are trimmed, lowercased and unique (enforced by MongoDB indexes)
 * - the password is stored only as a bcrypt hash in `passwordHash`
 * - toJSON/toObject never include the hash
 */

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const SALT_ROUNDS = 10;
const DISCOVERABILITY = ["everyone", "friends_of_friends", "nobody"];
const flag = { type: Boolean, default: true };

function cleanOutput(_doc, ret) {
  delete ret._id; // the `id` virtual (string) replaces it
  delete ret.passwordHash;
  delete ret.password;
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false keeps the hash out of every query unless asked for with .select("+passwordHash")
    passwordHash: { type: String, required: true, select: false },
    photoUrl: { type: String, default: "" },
    interests: { type: [String], default: [] },
    settings: {
      notifications: {
        listInvites: flag,
        votes: flag,
        newPlaces: flag,
        friendRequests: flag,
      },
      discoverability: { type: String, enum: DISCOVERABILITY, default: "everyone" },
    },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false }
);

// Write-only virtual: `new User({ password: "plain" })` stores a hash, never the plain text.
userSchema.virtual("password").set(function (plain) {
  this.$locals.plainPassword = plain;
});

userSchema.pre("validate", async function () {
  const plain = this.$locals.plainPassword;
  if (plain === undefined) return;
  this.passwordHash = await bcrypt.hash(String(plain), SALT_ROUNDS);
  this.$locals.plainPassword = undefined;
});

// Needs the hash loaded: query with .select("+passwordHash").
userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(String(plain), this.passwordHash);
};

userSchema.set("toJSON", { virtuals: true, transform: cleanOutput });
userSchema.set("toObject", { virtuals: true, transform: cleanOutput });

const User = mongoose.models.User || mongoose.model("User", userSchema);
User.DISCOVERABILITY = DISCOVERABILITY;

module.exports = User;