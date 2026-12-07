/**
 * Create-flow routes.
 *
 * GET  /api/cities
 * POST /api/links/lookup
 * GET  /api/places/:id/card
 * GET  /api/cities/:id/search?q=
 * GET  /api/search?city=&q=
 */

const express = require("express");
const { body, query } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { cityFromText, findCityById, listCities, searchCity } = require("../logic/citySearch");
const { getPlaceCard } = require("../logic/placeCard");
const { lookupPastedLink } = require("../logic/pastedLink");

const router = express.Router();

const searchTextRule = query("q").optional().isString().withMessage("Search text has to be one string.");

// A Places failure stays a short message. The API key is not included.
function placesFailure(res, err) {
  if (err && err.name === "PlacesError") {
    const status = err.reason === "missing_key" ? 503 : err.reason === "timeout" ? 504 : 502;
    return res.status(status).json({ error: err.message });
  }
  return res.status(500).json({ error: "The place search failed." });
}

// Suggestions for manual search. Saving can still create a city that is not here yet.
router.get("/cities", async (req, res) => {
  res.json(await listCities());
});

/**
 * Body: { url: "https://..." }
 * HTTP is 200 for every lookup result, including "empty" and "not_found".
 * Those live in the JSON body. 400 is only for a missing or non-string url.
 * See logic/pastedLink.js for the response shape.
 */
router.post(
  "/links/lookup",
  body("url").isString().withMessage("Send a link to look up."),
  validateRequest,
  async (req, res) => {
    res.json(await lookupPastedLink(req.body.url));
  }
);

/**
 * Identifying page, in one call.
 * Card fields plus duplicate (the saved row, or null) and sharingMessage.
 *
 * Optional: ?lookupId= the lookup.id from POST /api/links/lookup.
 * That adds the link photo and the "From TikTok" tag.
 */
router.get(
  "/places/:id/card",
  query("lookupId").optional().isMongoId().withMessage("Send the link id from the lookup."),
  validateRequest,
  async (req, res) => {
    const card = await getPlaceCard(req.params.id, req.query.lookupId, req.user.id);
    if (!card) return res.status(404).json({ error: "Place not found" });
    res.json(card);
  }
);

/**
 * Suggested Matches search box. :id is the cityId from the lookup.
 * Unknown city: 404. Blank q: 200 and [].
 */
router.get("/cities/:id/search", searchTextRule, validateRequest, async (req, res) => {
  const city = await findCityById(req.params.id);
  if (!city) return res.status(404).json({ error: "City not found" });

  try {
    res.json(await searchCity(city, req.query.q));
  } catch (err) {
    placesFailure(res, err);
  }
});

/**
 * Manual search. ?city= is what the user typed, for example "Madrid" or "Madrid, Spain".
 * The city does not have to be stored yet. Blank q: 200 and [].
 */
router.get(
  "/search",
  query("city")
    .isString().withMessage("Choose a city.").bail()
    .custom((value) => value.trim() !== "").withMessage("Choose a city."),
  searchTextRule,
  validateRequest,
  async (req, res) => {
    try {
      res.json(await searchCity(await cityFromText(req.query.city), req.query.q));
    } catch (err) {
      placesFailure(res, err);
    }
  }
);

module.exports = router;