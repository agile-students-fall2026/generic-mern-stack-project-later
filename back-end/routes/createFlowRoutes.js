/**
 * Create-flow routes.
 *
 * POST /api/links/lookup
 * GET  /api/places/:id/card
 * GET  /api/cities/:id/search?q=
 */

const express = require("express");
const { cities } = require("../data/demoData");
const {
  getCityById,
  getIdentifyingCard,
  findLinkLookupById,
  lookupLinkForApi,
  searchPlacesInCity,
} = require("../logic/createFlow");
const { CitySearchError, PlacesError, searchCityWithPlaces } = require("../logic/citySearch");

const router = express.Router();

// A failed lookup has no city; let the user choose from the searchable catalog.
// Include cities without a joined list, since saving can create a new city list.
router.get("/cities", (req, res) => {
  res.json(cities.map(({ id, name, country }) => ({ id, name, country })));
});

/**
 * Body: { url: "https://..." }
 *
 * HTTP is 200 for every result lookupLinkByUrl() knows how to return,
 * including "empty" and "not_found". Those words live in the JSON body.
 * They are not HTTP status codes. HTTP 400 is only for a missing or
 * non-string url.
 *
 * When body.status is "ok", body.lookup.status is a second status:
 *   found      -> Identifying
 *   ambiguous  -> Suggested Matches (body.candidates and body.cityId)
 *   not_found  -> the demo link exists, but it has no place
 */
router.post("/links/lookup", (req, res) => {
  const url = req.body && req.body.url;

  if (typeof url !== "string") {
    return res.status(400).json({ error: "Send a link to look up." });
  }

  res.json(lookupLinkForApi(url));
});

/**
 * Identifying page, in one call.
 * The JSON has every getPlaceCardData() field, plus:
 *   duplicate       saved-place row, or null
 *   sharingMessage  "Goes into your Paris list. ..."
 *
 * Optional: ?lookupId=lk_1
 * Pass the id from the lookup response when you still have the link.
 * That fills in the link photo and the "From TikTok" / "From Instagram" tag,
 * which is what getPlaceCardData(placeId, lookup) does on the page today.
 */
router.get("/places/:id/card", (req, res) => {
  let lookup = null;
  const lookupId = req.query.lookupId;

  if (lookupId !== undefined) {
    if (typeof lookupId !== "string" || lookupId.trim() === "") {
      return res.status(400).json({ error: "Send a link id like lk_1." });
    }

    lookup = findLinkLookupById(lookupId);
    if (!lookup) {
      return res.status(400).json({ error: "That link is not in the demo data." });
    }
  }

  const card = getIdentifyingCard(req.params.id, lookup);
  if (!card) {
    return res.status(404).json({ error: "Place not found" });
  }

  res.json(card);
});

/**
 * Manual search and the Suggested Matches search box.
 * :id is the city id, for example c_paris. ?q= is the text in the box.
 *
 * Unknown city: 404. Blank q: 200 and [].
 * A Places failure stays a short message. The API key is not included.
 */
router.get("/cities/:id/search", async (req, res) => {
  const city = getCityById(req.params.id);
  if (!city) {
    return res.status(404).json({ error: "City not found" });
  }

  const query = req.query.q;
  if (query !== undefined && typeof query !== "string") {
    return res.status(400).json({ error: "Search text has to be one string." });
  }

  try {
    const rows = await searchCityWithPlaces(city, query || "");
    res.json(rows);
  } catch (err) {
    if (err instanceof CitySearchError) {
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof PlacesError || (err && err.name === "PlacesError")) {
      const status = err.reason === "missing_key" ? 503 : err.reason === "timeout" ? 504 : 502;
      return res.status(status).json({ error: err.message });
    }
    return res.status(500).json({ error: "The place search failed." });
  }
});

module.exports = router;
