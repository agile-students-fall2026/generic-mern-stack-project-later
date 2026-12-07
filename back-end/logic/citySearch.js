/**
 * Manual search. GET /api/cities/:id/search calls Text Search with a
 * location bias around the city the user picked, instead of filtering
 * the demo place list.
 *
 * The page still reads placeId, name, subtitle, categoryId, categoryLabel,
 * neighborhood, photoUrl, and bestMatch. Those fields stay.
 */

const { places, categories } = require("../data/demoData");
const { searchText, PlacesError } = require("./googlePlaces");
const { CITY_RADIUS_M } = require("./linkLookup");

class CitySearchError extends Error {
  constructor(message, reason) {
    super(message);
    this.name = "CitySearchError";
    this.reason = reason;
  }
}

// Same primaryType mapping as linkLookup.js, so a restaurant still badges as Food.
function categoryFromPrimaryType(primaryType) {
  const type = String(primaryType || "");
  if (/restaurant|cafe|bakery|bar|meal_|food|diner/i.test(type)) return "food";
  if (/store|shopping|mall/i.test(type)) return "shopping";
  if (/museum|art_gallery|art_/i.test(type)) return "artsculture";
  if (/night_club/i.test(type)) return "nightlife";
  if (/park|tourist_attraction/i.test(type)) return "viewpoint";
  if (/gym|spa|stadium|amusement/i.test(type)) return "activities";
  return "other";
}

function categoryLabel(categoryId) {
  const category = categories.find((item) => item.id === categoryId);
  return category ? category.label : "Other";
}

function componentText(components, type) {
  const match = (components || []).find((row) => Array.isArray(row.types) && row.types.includes(type));
  if (!match) return "";
  return match.longText || match.shortText || "";
}

function neighborhoodFrom(components) {
  return componentText(components, "neighborhood")
    || componentText(components, "sublocality_level_1")
    || componentText(components, "sublocality");
}

// Bias is a preference, not a hard wall. Text Search has no city-name bias.
function biasForCity(city) {
  const center = city && city.coordinates;
  const lat = center && center.lat;
  const lng = center && center.lng;
  if (typeof lat !== "number" || typeof lng !== "number") {
    throw new CitySearchError("That city has no map center to search around.", "no_center");
  }
  return {
    circle: {
      center: { latitude: lat, longitude: lng },
      radius: CITY_RADIUS_M,
    },
  };
}

/**
 * The confirm screen loads a place by id from this same array.
 * Remember the Google id, name, category, neighborhood, and pin.
 * Do not copy the formatted address.
 */
function rememberPlace(catalog, city, googlePlace, fields) {
  const existing = catalog.find((item) => item.id === googlePlace.id);
  if (existing) return existing.id;

  catalog.push({
    id: googlePlace.id,
    cityId: city.id,
    name: fields.name,
    categoryId: fields.categoryId,
    neighborhood: fields.neighborhood,
    coordinates: fields.coordinates,
    photoUrl: "",
  });
  return googlePlace.id;
}

function toRow(catalog, city, googlePlace) {
  if (!googlePlace || !googlePlace.id || !googlePlace.displayName) return null;

  const categoryId = categoryFromPrimaryType(googlePlace.primaryType);
  const label = categoryLabel(categoryId);
  const neighborhood = neighborhoodFrom(googlePlace.addressComponents);
  const coordinates = googlePlace.location
    ? { lat: googlePlace.location.latitude, lng: googlePlace.location.longitude }
    : undefined;

  const placeId = rememberPlace(catalog, city, googlePlace, {
    name: googlePlace.displayName,
    categoryId,
    neighborhood,
    coordinates,
  });

  return {
    placeId,
    name: googlePlace.displayName,
    subtitle: neighborhood ? `${label} - ${neighborhood}` : label,
    categoryId,
    categoryLabel: label,
    neighborhood,
    photoUrl: "",
    // Manual search does not pick a best row. The user chooses.
    bestMatch: false,
  };
}

/**
 * Blank text is an empty box, not a search. Otherwise one Text Search call,
 * biased to the city center. Pass searchText and places in tests.
 */
async function searchCityWithPlaces(city, query, deps = {}) {
  const text = String(query || "").trim();
  if (!text) return [];

  const search = deps.searchText || searchText;
  const catalog = deps.places || places;
  const { places: found } = await search(text, { locationBias: biasForCity(city) });

  return (found || []).map((place) => toRow(catalog, city, place)).filter(Boolean);
}

module.exports = {
  CitySearchError,
  PlacesError,
  searchCityWithPlaces,
};
