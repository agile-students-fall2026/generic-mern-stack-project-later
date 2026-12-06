/**
 * T16: Google Places Text Search.
 * One call, the field mask from S5, optional location bias, a timeout,
 * and errors that never include the API key.
 */

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.addressComponents",
  "places.types",
  "places.primaryType",
  "places.googleMapsUri",
].join(",");
const PAGE_SIZE = 5;
const TIMEOUT_MS = 8000;

class PlacesError extends Error {
  constructor(message, { reason, status = null, detail = "" } = {}) {
    super(message);
    this.name = "PlacesError";
    this.reason = reason;
    this.status = status;
    // Safe to log. The key is stripped before this is set.
    this.detail = detail;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function withoutKey(text, apiKey) {
  const raw = text ? String(text) : "";
  if (!apiKey) return raw;
  return raw.split(String(apiKey)).join("[key]");
}

function isTimeout(err) {
  return Boolean(err) && (err.name === "TimeoutError" || err.name === "AbortError");
}

function normalizePlace(place) {
  const location = place && place.location;
  const hasPoint = location
    && typeof location.latitude === "number"
    && typeof location.longitude === "number";
  const displayName = place && place.displayName;

  return {
    id: (place && place.id) || null,
    displayName: displayName && displayName.text ? displayName.text : "",
    formattedAddress: (place && place.formattedAddress) || "",
    location: hasPoint
      ? { latitude: location.latitude, longitude: location.longitude }
      : null,
    addressComponents: place && Array.isArray(place.addressComponents) ? place.addressComponents : [],
    types: place && Array.isArray(place.types) ? place.types : [],
    primaryType: (place && place.primaryType) || null,
    googleMapsUri: (place && place.googleMapsUri) || null,
  };
}

/**
 * textQuery is required. locationBias is optional and forwarded as given
 * (T17 sends a circle for an area tag; manual search will send a city bias).
 * Pass fetch and apiKey in tests so this never hits the network.
 */
async function searchText(textQuery, options = {}) {
  const query = typeof textQuery === "string" ? textQuery.trim() : "";
  if (!query) {
    throw new PlacesError("Enter a place to search for.", { reason: "invalid" });
  }

  let locationBias;
  if (options.locationBias != null) {
    if (!isPlainObject(options.locationBias)) {
      throw new PlacesError("Location bias has to be an object.", { reason: "invalid" });
    }
    locationBias = options.locationBias;
  }

  const apiKey = options.apiKey !== undefined
    ? options.apiKey
    : process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey || !String(apiKey).trim()) {
    throw new PlacesError("Places search is not configured.", { reason: "missing_key" });
  }

  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : TIMEOUT_MS;
  const fetchImpl = options.fetch || globalThis.fetch;
  const body = { textQuery: query, pageSize: PAGE_SIZE, languageCode: "en" };
  if (locationBias) body.locationBias = locationBias;

  try {
    const response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": String(apiKey),
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = await response.json().catch(() => null);

    if (!response.ok) {
      const googleMessage = json && json.error && json.error.message;
      throw new PlacesError("The place search failed.", {
        reason: "http",
        status: response.status,
        detail: withoutKey(googleMessage, apiKey) || "The place search returned an error.",
      });
    }
    if (!json || typeof json !== "object") {
      throw new PlacesError("The place search failed.", {
        reason: "bad_response",
        status: response.status,
      });
    }

    const places = Array.isArray(json.places) ? json.places : [];
    return { places: places.map(normalizePlace) };
  } catch (err) {
    if (err instanceof PlacesError || (err && err.name === "PlacesError")) throw err;
    if (isTimeout(err)) {
      throw new PlacesError("The place search took too long.", { reason: "timeout" });
    }
    throw new PlacesError("The place search could not be reached.", {
      reason: "network",
      detail: withoutKey(err && err.message, apiKey),
    });
  }
}

module.exports = {
  ENDPOINT,
  FIELD_MASK,
  PAGE_SIZE,
  TIMEOUT_MS,
  PlacesError,
  searchText,
};
