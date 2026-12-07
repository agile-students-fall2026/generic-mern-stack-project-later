const mongoose = require("mongoose");
const { categories } = require("../data/demoData");
const City = require("../models/city");
const List = require("../models/list");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");

const CATEGORY_IDS = categories.map((category) => category.id);

// A place can be on several lists: prefer one the viewer belongs to, else the first saved
async function findSavedPlace(placeId, userId) {
  const rows = await SavedPlace.find({ placeId }).sort({ savedAt: 1 });
  if (rows.length === 0) return null;

  const myLists = await List.find({ memberIds: userId }, "_id");
  const mine = rows.find((row) => myLists.some((list) => list._id.equals(row.listId)));
  return mine || rows[0];
}

// One Place is shared by every list that saved it, so only members of such a list may edit it
async function canEditPlace(placeId, userId) {
  if (!mongoose.isObjectIdOrHexString(userId)) return false;
  const myLists = await List.find({ memberIds: userId }, "_id").lean();
  if (myLists.length === 0) return false;
  const saved = await SavedPlace.exists({ placeId, listId: { $in: myLists.map((list) => list._id) } });
  return Boolean(saved);
}

// Returns "missing_place", "forbidden" or "ok"
async function checkEditAccess(placeId, userId) {
  if (!mongoose.isValidObjectId(placeId) || !(await Place.exists({ _id: placeId }))) return "missing_place";
  return (await canEditPlace(placeId, userId)) ? "ok" : "forbidden";
}

// Place detail for the screens, or null if the place doesn't exist
async function getPlaceDetail(placeId, userId) {
  if (!mongoose.isValidObjectId(placeId)) return null;
  const place = await Place.findById(placeId);
  if (!place) return null;

  const city = await City.findById(place.cityId);
  const category = categories.find((item) => item.id === place.categoryId);
  const saved = await findSavedPlace(place._id, userId);
  const savedBy = saved ? await User.findById(saved.savedBy) : null;

  return {
    id: place.id,
    cityId: String(place.cityId),
    cityName: city ? city.name : "",
    name: place.name,
    categoryId: place.categoryId,
    categoryLabel: category ? category.label : "Other",
    neighborhood: place.neighborhood,
    coordinates: place.coordinates ? { lat: place.coordinates.lat, lng: place.coordinates.lng } : null,
    photoUrl: saved?.thumbnailUrl ?? place.photoUrl,
    sourcePlatform: saved?.sourcePlatform ?? null,
    sourceUrl: saved?.sourceUrl ?? null,
    savedBy: savedBy ? {
      id: savedBy.id,
      name: savedBy.name,
      username: savedBy.username,
      photoUrl: savedBy.photoUrl,
    } : null,
    savedPlaceId: saved ? saved.id : null,
    canEdit: await canEditPlace(place._id, userId),
  };
}

// The route has already checked access and fields
async function updatePlaceDetails(placeId, { name, categoryId, neighborhood }) {
  if (!mongoose.isValidObjectId(placeId)) return { ok: false, reason: "missing_place" };

  const place = await Place.findById(placeId);
  if (!place) return { ok: false, reason: "missing_place" };

  place.name = name;
  place.categoryId = categoryId;
  place.neighborhood = neighborhood;
  await place.save();
  return { ok: true };
}

module.exports = { getPlaceDetail, updatePlaceDetails, checkEditAccess, CATEGORY_IDS };
