/**
 * T17: one TikTok post becomes confirm, Suggested Matches, or manual search.
 * Uses the LinkLookup and Place models. Does not call TikTok.
 *
 * Query order:
 *   venue tag, only when its city agrees with the caption
 *   → pinText
 *   → cleaned caption
 *   → manual search
 * An area tag is a locationBias, never the place.
 * A miss is not stored. LinkLookup says an absent URL is the not-found result.
 */

const Place = require("../models/place");
const LinkLookup = require("../models/linkLookup");
const { searchText } = require("./googlePlaces");

// Neighborhood circle. Wide enough for Chinatown or the West Village, not all of NYC.
const NEIGHBORHOOD_RADIUS_M = 2000;
// "New York" is the whole city. A 2km circle around that pin would drop Brooklyn.
const CITY_RADIUS_M = 20000;
const CITY_AREA_NAMES = new Set([
  "new york",
  "new york city",
  "nyc",
  "manhattan",
  "brooklyn",
  "queens",
  "bronx",
  "the bronx",
  "staten island",
]);
// Google calls the "Casa Orellana" pin "Orellana House". A pin may match on one
// shared word, but venue words like "house" are too common to count.
const MIN_SHARED_WORD = 5;
const VENUE_WORDS = new Set([
  "restaurant",
  "restaurante",
  "ristorante",
  "house",
  "place",
  "kitchen",
  "coffee",
  "bakery",
  "bistro",
  "brasserie",
  "trattoria",
  "pizzeria",
  "taqueria",
]);
// S5: Brooklyn came back with no locality. These still mean New York.
const NYC_BOROUGHS = new Set([
  "brooklyn",
  "manhattan",
  "queens",
  "bronx",
  "the bronx",
  "staten island",
]);

function norm(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Same cleaner as the spike: drop hashtags and emoji, keep @mentions.
function cleanCaption(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/#\w+/g, " ")
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function joinQuery(...parts) {
  return parts
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(", ");
}

function cityAliases(city) {
  const name = norm(city);
  if (!name) return [];
  const aliases = new Set([name]);
  if (name === "new york" || name === "new york city" || name === "nyc") {
    aliases.add("new york");
    aliases.add("new york city");
    aliases.add("nyc");
  }
  return [...aliases];
}

/**
 * The Nha Trang tag must not win just because the name matched.
 * "New York" also counts when the caption only says #nycdinner.
 * A hashtag has to start with the alias, so #grabandgopastanyc is not NYC.
 */
function captionMentionsCity(caption, city) {
  const aliases = cityAliases(city);
  if (!aliases.length || typeof caption !== "string" || !caption.trim()) return false;

  const text = norm(caption);
  const tags = caption.match(/#[\p{L}\p{N}_]+/gu) || [];
  const tagBodies = tags.map((tag) => norm(tag.slice(1)).replace(/ /g, ""));

  return aliases.some((alias) => {
    const compact = alias.replace(/ /g, "");
    const phrase = new RegExp(`(?:^| )${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: |$)`);
    if (phrase.test(` ${text} `)) return true;
    return tagBodies.some((body) => body === compact || body.startsWith(compact));
  });
}

// S5: a top-10 / numbered list is not one place. Don't ask Google.
function looksLikeList(caption) {
  if (typeof caption !== "string") return false;
  if (/\btop\s+\d+\b/i.test(caption)) return true;
  const numbered = caption.match(/(?:^|\s)\d{1,2}\.\s+\S/g);
  return Boolean(numbered && numbered.length >= 3);
}

// Spike substring rule, with a 4-character floor so "NY" cannot match "nyc".
function nameMatches(found, expected) {
  const left = norm(found);
  const right = norm(expected);
  if (left.length < 4 || right.length < 4) return false;
  return left.includes(right) || right.includes(left);
}

function distinctiveWords(value) {
  return norm(value)
    .split(" ")
    .filter((word) => word.length >= MIN_SHARED_WORD && !VENUE_WORDS.has(word));
}

function sharesWord(found, expected) {
  const words = new Set(distinctiveWords(expected));
  return distinctiveWords(found).some((word) => words.has(word));
}

// sharedWord is only for the short pin. A whole caption shares words with anything.
function classifyPlaces(places, nameHint, { sharedWord = false } = {}) {
  if (!Array.isArray(places) || places.length === 0) {
    return { outcome: "none", places: [] };
  }
  const isMatch = (place) => nameMatches(place.displayName, nameHint)
    || (sharedWord && sharesWord(place.displayName, nameHint));
  const matched = places.filter(isMatch);
  const topMatches = isMatch(places[0]);
  if (!topMatches || matched.length === 0) return { outcome: "none", places: [] };
  if (matched.length === 1) return { outcome: "confirm", places: [places[0]] };
  return { outcome: "suggested", places: matched };
}

function keywordsFrom(text) {
  return [...new Set(norm(text).split(" ").filter((word) => word.length > 2))].slice(0, 8);
}

function biasRadius(areaName) {
  return CITY_AREA_NAMES.has(norm(areaName)) ? CITY_RADIUS_M : NEIGHBORHOOD_RADIUS_M;
}

function componentText(components, type) {
  const match = (components || []).find((row) => Array.isArray(row.types) && row.types.includes(type));
  if (!match) return "";
  return match.longText || match.shortText || "";
}

// Reads the city name Places returned. Does not create the City document.
function cityNameFrom(googlePlace) {
  const parts = googlePlace.addressComponents;
  const raw = componentText(parts, "locality")
    || componentText(parts, "postal_town")
    || componentText(parts, "sublocality_level_1")
    || componentText(parts, "sublocality")
    || componentText(parts, "administrative_area_level_2");
  if (NYC_BOROUGHS.has(norm(raw))) return "New York";
  return raw;
}

function neighborhoodFrom(components) {
  return componentText(components, "neighborhood")
    || componentText(components, "sublocality_level_1")
    || componentText(components, "sublocality");
}

// Place.categoryId is our enum. primaryType is Google's.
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

/**
 * Fields Place actually stores. The formatted address and the Maps link
 * are not fields on that model, so they are dropped here.
 * Coordinates use lat/lng and are marked as the 30-day Places cache.
 */
function buildPlaceFields(googlePlace, cityId) {
  const fields = {
    cityId,
    googlePlaceId: googlePlace.id,
    googlePlaceIdCheckedAt: new Date(),
    name: googlePlace.displayName,
    categoryId: categoryFromPrimaryType(googlePlace.primaryType),
    neighborhood: neighborhoodFrom(googlePlace.addressComponents),
    addressComponents: (googlePlace.addressComponents || [])
      .filter((part) => part && (part.longText || part.shortText))
      .map((part) => ({
        longText: part.longText || "",
        shortText: part.shortText || "",
        types: Array.isArray(part.types) ? part.types : [],
      })),
  };
  if (googlePlace.location) {
    fields.coordinates = {
      lat: googlePlace.location.latitude,
      lng: googlePlace.location.longitude,
    };
    fields.coordinatesFetchedAt = new Date();
    fields.coordinatesSource = "places";
  }
  return fields;
}

function buildAttempts(extraction) {
  const caption = typeof extraction.caption === "string" ? extraction.caption : "";
  const tag = extraction.locationTag;
  const attempts = [];

  // The tag name is the hint, so a second branch of that name is Suggested Matches.
  if (tag && tag.kind === "venue" && captionMentionsCity(caption, tag.city)) {
    const textQuery = joinQuery(tag.name, tag.address);
    if (textQuery) {
      attempts.push({ source: "venue-tag", textQuery, nameHint: tag.name || textQuery, useBias: false });
    }
  }

  const pin = cleanCaption(extraction.pinText);
  if (pin) attempts.push({ source: "pin", textQuery: pin, nameHint: pin, useBias: true, sharedWord: true });

  const cleaned = cleanCaption(caption);
  if (cleaned && cleaned !== pin) {
    attempts.push({ source: "caption", textQuery: cleaned, nameHint: cleaned, useBias: true });
  }
  return attempts;
}

/**
 * locationBias is a circle, not a neighborhood name.
 * The area search is only used to find that circle. Its places are not candidates.
 */
async function biasForArea(tag, search) {
  if (!tag || tag.kind !== "area") return undefined;
  const textQuery = joinQuery(tag.name, tag.address);
  if (!textQuery) return undefined;

  const result = await search(textQuery);
  const point = result.places[0] && result.places[0].location;
  if (!point) return undefined;

  return {
    circle: {
      center: { latitude: point.latitude, longitude: point.longitude },
      radius: biasRadius(tag.name),
    },
  };
}

function screenFor(status) {
  if (status === "found") return "confirm";
  if (status === "ambiguous") return "suggested";
  return "manual";
}

function cityRequired() {
  const err = new Error("That place has no city yet.");
  err.reason = "city_required";
  return err;
}

// An edited place keeps the name already stored. The Google id is the key.
async function upsertPlace(PlaceModel, googlePlace, cityId) {
  const existing = await PlaceModel.findOne({ googlePlaceId: googlePlace.id });
  if (existing) return existing;
  return PlaceModel.create(buildPlaceFields(googlePlace, cityId));
}

const mongoCache = {
  get(url) {
    return LinkLookup.findOne({ url }).lean();
  },
  save(row) {
    return LinkLookup.findOneAndUpdate(
      { url: row.url },
      { $setOnInsert: row },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
  },
};

function manual(reason) {
  return { screen: "manual", reason, lookup: null, places: [], fromCache: false };
}

/**
 * extraction: { platform, url, status, locationTag, caption, pinText }
 * deps.resolveCityId(cityName, googlePlace) must return a City _id before a
 * match can be cached. This file does not create the city.
 * A PlacesError is not cached.
 */
async function lookupFromExtraction(extraction, deps = {}) {
  const search = deps.searchText || searchText;
  const cache = deps.cache || mongoCache;
  const PlaceModel = deps.Place || Place;
  const resolveCityId = deps.resolveCityId;
  const url = extraction && typeof extraction.url === "string" ? extraction.url.trim() : "";

  if (!url) return manual("missing_url");

  const platform = String((extraction && extraction.platform) || "").trim().toLowerCase();
  if (platform && platform !== "tiktok") return manual("unsupported_platform");

  const cached = await cache.get(url);
  if (cached) {
    return {
      screen: screenFor(cached.status),
      reason: "cache",
      lookup: cached,
      places: [],
      fromCache: true,
    };
  }

  if (!extraction || extraction.status !== "ok") return manual("unavailable");
  if (looksLikeList(extraction.caption)) return manual("list");

  const attempts = buildAttempts(extraction);
  if (attempts.length === 0) return manual("no_query");

  // A confident venue tag should not spend a second request on the neighborhood.
  let locationBias;
  let biasReady = false;
  async function areaBias() {
    if (!biasReady) {
      locationBias = await biasForArea(extraction.locationTag, (textQuery) => search(textQuery));
      biasReady = true;
    }
    return locationBias;
  }

  for (const attempt of attempts) {
    const bias = attempt.useBias ? await areaBias() : undefined;
    const result = await search(attempt.textQuery, bias ? { locationBias: bias } : {});
    const classified = classifyPlaces(result.places, attempt.nameHint, attempt);
    if (classified.outcome === "none") continue;

    const storedPlaces = [];
    for (const googlePlace of classified.places) {
      if (typeof resolveCityId !== "function") throw cityRequired();
      const cityId = await resolveCityId(cityNameFrom(googlePlace), googlePlace);
      if (!cityId) throw cityRequired();
      storedPlaces.push(await upsertPlace(PlaceModel, googlePlace, cityId));
    }

    const row = {
      url,
      platform: "TikTok",
      status: classified.outcome === "confirm" ? "found" : "ambiguous",
      fetchedAt: new Date(),
    };
    if (row.status === "found") {
      row.placeId = storedPlaces[0]._id;
    } else {
      // Candidate placeId is required. The name stays on the Place document.
      row.keywords = keywordsFrom(attempt.textQuery);
      row.candidates = storedPlaces.map((doc, index) => ({
        placeId: doc._id,
        bestMatch: index === 0,
      }));
    }

    const lookup = await cache.save(row);
    return {
      screen: screenFor(row.status),
      reason: row.status,
      lookup,
      places: storedPlaces,
      fromCache: false,
    };
  }

  return manual("no_match");
}

module.exports = {
  lookupFromExtraction,
  buildPlaceFields,
  NEIGHBORHOOD_RADIUS_M,
  CITY_RADIUS_M,
};