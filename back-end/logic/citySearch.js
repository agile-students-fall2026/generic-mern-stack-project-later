/**
 * Manual search (#287). Text Search around a city. Every result is stored as a
 * Place, so the confirm card and save can load it by its MongoDB id.
 *
 * A city with a center biases the search around it. A city nobody has saved
 * yet has no center, so its name goes into the query: "Casa Orellana, Madrid".
 */

const mongoose = require("mongoose");
const City = require("../models/city");
const Place = require("../models/place");
const { searchText } = require("./googlePlaces");
const { buildPlaceFields, CITY_RADIUS_M } = require("./linkLookup");
const { resolveCityId } = require("./cities");
const { placeRow } = require("./placeRows");

function biasFor(city) {
  const center = city.coordinates;
  if (!center) return undefined;
  return {
    circle: {
      center: { latitude: center.lat, longitude: center.lng },
      radius: CITY_RADIUS_M,
    },
  };
}

// The Google id is the key, same as a pasted link. A second search reuses the Place.
async function storePlace(googlePlace) {
  const existing = await Place.findOne({ googlePlaceId: googlePlace.id }).lean();
  if (existing) return existing;

  const cityId = await resolveCityId(null, googlePlace);
  if (!cityId) return null;
  try {
    return (await Place.create(buildPlaceFields(googlePlace, cityId))).toObject();
  } catch (error) {
    if (error.code !== 11000) throw error;
    return Place.findOne({ googlePlaceId: googlePlace.id }).lean();
  }
}

/** city is a City document, or { name } for a city that is not stored yet. Blank text is []. */
async function searchCity(city, query) {
  const text = String(query || "").trim();
  if (!text) return [];

  const bias = biasFor(city);
  const { places } = bias
    ? await searchText(text, { locationBias: bias })
    : await searchText(`${text}, ${city.name}`);

  const rows = [];
  for (const googlePlace of places) {
    if (!googlePlace.id || !googlePlace.displayName) continue;
    const place = await storePlace(googlePlace);
    if (place) rows.push(placeRow(place));
  }
  return rows;
}

// Case-insensitive whole-string match. Typed text is escaped, so "St. Louis" is literal.
function exactly(value) {
  return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

/** "Madrid" or "Madrid, Spain". A stored City is used when one matches, so its center applies. */
async function cityFromText(value) {
  const [name, country] = value.split(",").map((part) => part.trim());
  const filter = { name: exactly(name) };
  if (country) filter.country = exactly(country);
  const city = await City.findOne(filter).lean();
  return city || { name: value.trim() };
}

async function findCityById(cityId) {
  if (!mongoose.isObjectIdOrHexString(cityId)) return null;
  return City.findById(cityId).lean();
}

/** Every stored city, for the suggestions under the City box. */
async function listCities() {
  const cities = await City.find({}, "name country").sort({ name: 1 }).lean();
  return cities.map(({ _id, name, country }) => ({ id: String(_id), name, country }));
}

module.exports = {
  cityFromText,
  findCityById,
  listCities,
  searchCity,
};