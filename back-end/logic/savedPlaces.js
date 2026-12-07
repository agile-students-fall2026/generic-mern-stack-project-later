/**
 * Save a place onto the current user's city list.
 *
 * The city comes from the place's addressComponents: locality + country.
 * That pair finds or creates the City, then the user's List for that city.
 * The SavedPlace is inserted, or the existing row is returned as a duplicate.
 */

const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const City = require("../models/city");
const List = require("../models/list");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const { SOURCE_PLATFORMS } = require("../data/demoData");

const NYC_BOROUGHS = new Set([
  "brooklyn",
  "manhattan",
  "queens",
  "bronx",
  "the bronx",
  "staten island",
]);

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

function componentText(components, type) {
  const match = (components || []).find(
    (row) => Array.isArray(row.types) && row.types.includes(type)
  );
  if (!match) return "";
  return String(match.longText || match.shortText || "").trim();
}

/**
 * { name, country } or null when either part is missing.
 * locality is the city name. A NYC borough with no locality is New York.
 */
function cityFromAddress(components) {
  const country = componentText(components, "country");
  let name = componentText(components, "locality")
    || componentText(components, "postal_town")
    || componentText(components, "sublocality_level_1")
    || componentText(components, "sublocality")
    || componentText(components, "administrative_area_level_2");

  if (NYC_BOROUGHS.has(norm(name))) name = "New York";
  if (!name || !country) return null;
  return { name, country };
}

function prepareLookup(lookup) {
  if (lookup === undefined || lookup === null) {
    return { ok: true, lookup: undefined };
  }

  if (typeof lookup !== "object" || Array.isArray(lookup)) {
    return { ok: false, error: "Lookup info has to be an object." };
  }

  const platform = lookup.platform;
  const url = lookup.url;
  const thumbnailUrl = lookup.thumbnailUrl;

  if (platform !== undefined && typeof platform !== "string") {
    return { ok: false, error: "Platform has to be text." };
  }
  if (url !== undefined && typeof url !== "string") {
    return { ok: false, error: "The link url has to be text." };
  }
  if (thumbnailUrl !== undefined && typeof thumbnailUrl !== "string") {
    return { ok: false, error: "The thumbnail has to be text." };
  }

  if (platform && !SOURCE_PLATFORMS.includes(platform)) {
    return { ok: false, error: "Pick TikTok or Instagram." };
  }

  return {
    ok: true,
    lookup: { platform, url, thumbnailUrl },
  };
}

// coordinates is optional. It is only written when the city is new.
async function findOrCreateCity(name, country, session, coordinates) {
  const onInsert = coordinates ? { name, country, coordinates } : { name, country };
  try {
    return await City.findOneAndUpdate(
      { name, country },
      { $setOnInsert: onInsert },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true, session }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return City.findOne({ name, country }).session(session);
  }
}

async function findOrCreateList(userId, city, session) {
  const existing = await List.findOne({ cityId: city._id, memberIds: userId }).session(session);
  if (existing) return existing;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const [list] = await List.create([{
        cityId: city._id,
        ownerId: userId,
        memberIds: [userId],
        description: `${city.name} list.`,
        inviteCode: randomBytes(3).toString("hex").toUpperCase(),
      }], { session });
      return list;
    } catch (error) {
      if (error.code !== 11000) throw error;
      const raced = await List.findOne({ cityId: city._id, memberIds: userId }).session(session);
      if (raced) return raced;
    }
  }

  throw new Error("Could not create a list.");
}

/**
 * { ok: false, reason: "missing_place" }
 * { ok: false, reason: "missing_city", error }
 * { ok: false, reason: "invalid_user", error }
 * { ok: false, reason: "duplicate", savedPlaceId, placeId }
 * { ok: true, placeId, placeName, cityId, cityName, listId, savedPlaceId }
 *
 * The route turns missing_place into 404, missing_city into 400,
 * invalid_user into 401, and duplicate into 409.
 */
async function savePlaceToList({ placeId, lookup, userId }, attempt = 0) {
  if (!mongoose.isObjectIdOrHexString(userId)) {
    return { ok: false, reason: "invalid_user", error: "Log in to continue." };
  }
  if (!mongoose.isObjectIdOrHexString(placeId)) {
    return { ok: false, reason: "missing_place" };
  }

  const session = await mongoose.startSession();
  try {
    let outcome;
    await session.withTransaction(async () => {
      const place = await Place.findById(placeId).session(session);
      if (!place) {
        outcome = { ok: false, reason: "missing_place" };
        return;
      }

      const cityParts = cityFromAddress(place.addressComponents);
      if (!cityParts) {
        outcome = {
          ok: false,
          reason: "missing_city",
          error: "This place has no city in its address.",
        };
        return;
      }

      const city = await findOrCreateCity(cityParts.name, cityParts.country, session);
      if (!city) throw new Error("Could not find or create the city.");

      if (!place.cityId || !place.cityId.equals(city._id)) {
        place.cityId = city._id;
        await place.save({ session });
      }

      const list = await findOrCreateList(userId, city, session);
      const duplicate = await SavedPlace.findOne({
        listId: list._id,
        placeId: place._id,
      }).session(session);

      if (duplicate) {
        outcome = {
          ok: false,
          reason: "duplicate",
          savedPlaceId: String(duplicate._id),
          placeId: String(place._id),
        };
        return;
      }

      const fields = {
        listId: list._id,
        placeId: place._id,
        savedBy: userId,
        sourceUrl: (lookup && lookup.url) || "",
      };
      if (lookup && lookup.platform === "TikTok") fields.sourcePlatform = "TikTok";
      const thumbnailUrl = (lookup && lookup.thumbnailUrl) || place.photoUrl;
      if (thumbnailUrl) fields.thumbnailUrl = thumbnailUrl;

      const [saved] = await SavedPlace.create([fields], { session });
      outcome = {
        ok: true,
        placeId: String(place._id),
        placeName: place.name,
        cityId: String(city._id),
        cityName: city.name,
        listId: String(list._id),
        savedPlaceId: String(saved._id),
      };
    });
    return outcome;
  } catch (error) {
    // A concurrent save created the city, the list, or this SavedPlace first.
    if (error.code === 11000 && attempt < 2) {
      return savePlaceToList({ placeId, lookup, userId }, attempt + 1);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  cityFromAddress,
  findOrCreateCity,
  prepareLookup,
  savePlaceToList,
};