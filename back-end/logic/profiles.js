const mongoose = require("mongoose");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");
const { categories } = require("../data/demoData");
const { getCityHeaders } = require("./cityListQueries");

const DUPLICATE_KEY = 11000;
const isId = (value) => mongoose.isObjectIdOrHexString(value);
const labelFor = (id) => categories.find((category) => category.id === id)?.label;

/**
 * Profile screen data, or null when the user does not exist.
 * Shape: { id, name, username, photoUrl, interests: string[],
 *          stats: { placesSaved, cityLists, placesVisited }, cities: [{ id, name, placeCount }] }
 */
async function getUserProfile(userId) {
  if (!isId(userId)) return null;
  const user = await User.findById(userId, "name username photoUrl interests").lean();
  if (!user) return null;

  const [cities, placesSaved, placesVisited] = await Promise.all([
    getCityHeaders(userId),
    SavedPlace.countDocuments({ savedBy: user._id }),
    // There is no Visit model yet, so count the raw collection.
    mongoose.connection.collection("visits").countDocuments({ userId: user._id }),
  ]);

  return {
    id: String(user._id),
    name: user.name,
    username: user.username,
    photoUrl: user.photoUrl,
    interests: user.interests.map(labelFor).filter(Boolean),
    stats: { placesSaved, cityLists: cities.length, placesVisited },
    cities: cities.map(({ id, name, placeCount }) => ({ id, name, placeCount })),
  };
}

/**
 * Changes name, username, photoUrl, interests and/or discoverability of `userId`. The route has already validated the fields.
 * Returns { profile } or { status, error }.
 */
async function updateProfile(userId, { name, username, photoUrl, interests, discoverability }) {
  const user = isId(userId) ? await User.findById(userId) : null;
  if (!user) return { status: 404, error: "User not found." };

  if (username !== undefined) {
    const taken = await User.exists({ _id: { $ne: user._id }, username: username.trim().toLowerCase() });
    if (taken) return { status: 409, error: "That username is taken." };
  }

  if (name !== undefined) user.name = name;
  if (username !== undefined) user.username = username; // the schema trims and lowercases it
  if (photoUrl) user.photoUrl = photoUrl; // an empty string keeps the current photo
  if (interests !== undefined) user.interests = [...new Set(interests)];
  if (discoverability !== undefined) user.settings.discoverability = discoverability;

  try {
    // Everything is saved together, or nothing is.
    await user.save();
  } catch (error) {
    if (error.code === DUPLICATE_KEY) return { status: 409, error: "That username is taken." };
    throw error;
  }
  return { profile: await getUserProfile(userId) };
}

module.exports = { getUserProfile, updateProfile };
