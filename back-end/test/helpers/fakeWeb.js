const { ENDPOINT } = require("../../logic/googlePlaces");

/** The page TikTok serves for one post, so no test calls TikTok. */
function tiktokPage({ caption, poi }) {
    const itemStruct = { desc: caption };
    if (poi) itemStruct.poi = { name: poi.name, address: poi.address, city: poi.city, ttTypeNameSuper: poi.type };
    const data = { __DEFAULT_SCOPE__: { "webapp.video-detail": { itemInfo: { itemStruct } } } };
    return `<html><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(data)}</script></body></html>`;
}

/** One Places Text Search result, in Google's own JSON shape. */
function googlePlace({ id, name, city, country, lat, lng, neighborhood, primaryType = "restaurant" }) {
    const addressComponents = [
        { longText: city, shortText: city, types: ["locality", "political"] },
        { longText: country, shortText: country, types: ["country", "political"] },
    ];
    if (neighborhood) {
        addressComponents.unshift({ longText: neighborhood, shortText: neighborhood, types: ["neighborhood", "political"] });
    }
    return {
        id,
        displayName: { text: name, languageCode: "en" },
        formattedAddress: `${name}, ${city}, ${country}`,
        location: { latitude: lat, longitude: lng },
        addressComponents,
        types: [primaryType],
        primaryType,
    };
}

/**
 * A stand-in for globalThis.fetch.
 * pages: TikTok URL -> HTML. places: Places textQuery -> results. Anything else is a 404.
 * placesCalls lists every textQuery sent to Places. placesBodies has the full request bodies.
 */
function fakeWeb({ pages = {}, places = {} } = {}) {
    const placesCalls = [];
    const placesBodies = [];
    async function fetch(url, init = {}) {
        if (url === ENDPOINT) {
            const body = JSON.parse(init.body);
            placesCalls.push(body.textQuery);
            placesBodies.push(body);
            return Response.json({ places: places[body.textQuery] || [] });
        }
        if (typeof pages[url] === "string") return new Response(pages[url], { status: 200 });
        return new Response("Not found", { status: 404 });
    }
    return { fetch, placesCalls, placesBodies };
}

module.exports = { tiktokPage, googlePlace, fakeWeb };