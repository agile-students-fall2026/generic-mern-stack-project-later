/**
 * POST /api/links/lookup (#287): read the TikTok post, then find the place with Places.
 * The response keeps the shape the Create page already reads:
 *   { status: "empty" }
 *   { status: "not_found", reason }       -> manual search
 *   { status: "ok", lookup, candidates, cityId }
 * lookup.status is "found" (Identifying) or "ambiguous" (Suggested Matches).
 */

const Place = require("../models/place");
const { extractTikTokPost, isTikTokUrl } = require("./tiktokExtraction");
const { lookupFromExtraction } = require("./linkLookup");
const { resolveCityId } = require("./cities");
const { placeRow } = require("./placeRows");

function notFound(reason) {
    return { status: "not_found", reason };
}

// Fields the next pages use. Missing ones are left off so the save body still validates.
function lookupJson(lookup) {
    return {
        id: String(lookup._id),
        url: lookup.url,
        platform: lookup.platform,
        status: lookup.status,
        placeId: lookup.placeId ? String(lookup.placeId) : undefined,
        keywords: lookup.keywords || [],
        thumbnailUrl: lookup.thumbnailUrl || undefined,
    };
}

async function lookupPastedLink(rawUrl) {
    const url = rawUrl.trim();
    if (!url) return { status: "empty" };
    if (!isTikTokUrl(url)) return notFound("unsupported_platform");

    let result;
    try {
        result = await lookupFromExtraction(await extractTikTokPost(url), { resolveCityId });
    } catch (error) {
        // Places being down, or a place with no city, still leaves manual search.
        if (error && (error.name === "PlacesError" || error.reason === "city_required")) {
            return notFound(error.reason);
        }
        throw error;
    }
    if (result.screen === "manual") return notFound(result.reason);

    // A cached lookup comes back without its places, so always read them by id.
    const { lookup } = result;
    const picks = lookup.status === "found"
        ? [{ placeId: lookup.placeId, bestMatch: true }]
        : lookup.candidates;
    const places = await Place.find({ _id: { $in: picks.map((pick) => pick.placeId) } }).lean();
    const byId = new Map(places.map((place) => [String(place._id), place]));
    const rows = picks
        .filter((pick) => byId.has(String(pick.placeId)))
        .map((pick) => placeRow(byId.get(String(pick.placeId)), pick.bestMatch === true));
    if (rows.length === 0) return notFound("missing_place");

    return {
        status: "ok",
        lookup: lookupJson(lookup),
        candidates: lookup.status === "ambiguous" ? rows : [],
        cityId: String(byId.get(rows[0].placeId).cityId),
    };
}

module.exports = { lookupPastedLink };