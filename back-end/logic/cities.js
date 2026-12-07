/**
 * Cities come from Places, not from a fixed list (#287).
 * resolveCityId is the resolver lookupFromExtraction needs before it can store a place.
 */

const { cityFromAddress, findOrCreateCity } = require("./savedPlaces");

// A new city has no center yet. Its first place stands in, so manual search can bias around it.
function centerFrom(googlePlace) {
    const point = googlePlace && googlePlace.location;
    if (!point) return undefined;
    return { lat: point.latitude, lng: point.longitude };
}

/**
 * Uses the same locality + country rule as saving, so the lookup and the
 * save land on the same City. cityName is what linkLookup.js read; the
 * address components already hold it, with the country.
 */
async function resolveCityId(cityName, googlePlace) {
    const parts = cityFromAddress(googlePlace && googlePlace.addressComponents);
    if (!parts) return null;

    const city = await findOrCreateCity(parts.name, parts.country, undefined, centerFrom(googlePlace));
    return city._id;
}

module.exports = { resolveCityId };