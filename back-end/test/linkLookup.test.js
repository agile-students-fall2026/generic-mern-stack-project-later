const mongoose = require("mongoose");
const { expect } = require("chai");
const { PlacesError } = require("../logic/googlePlaces");
const { lookupFromExtraction, NEIGHBORHOOD_RADIUS_M, CITY_RADIUS_M } = require("../logic/linkLookup");

const cityId = new mongoose.Types.ObjectId();

function place(name, extra = {}) {
  return {
    id: extra.id || `id-${name}`,
    displayName: name,
    formattedAddress: "1 Main St, New York, NY",
    location: { latitude: 40.72, longitude: -73.99 },
    addressComponents: [{ longText: "Manhattan", types: ["sublocality_level_1", "sublocality"] }],
    types: ["restaurant"],
    primaryType: "restaurant",
    googleMapsUri: "https://maps.example/place",
    ...extra,
  };
}

function memoryCache() {
  const rows = new Map();
  return {
    rows,
    async get(url) {
      return rows.get(url) || null;
    },
    async save(row) {
      rows.set(row.url, { ...row });
      return rows.get(row.url);
    },
  };
}

function fakePlaceModel() {
  const created = [];
  return {
    created,
    async findOne(query) {
      return created.find((row) => row.googlePlaceId === query.googlePlaceId) || null;
    },
    async create(doc) {
      const row = { _id: new mongoose.Types.ObjectId(), ...doc };
      created.push(row);
      return row;
    },
  };
}

function scriptedSearch(steps) {
  const calls = [];
  return {
    calls,
    async searchText(textQuery, options = {}) {
      calls.push({ textQuery, locationBias: options.locationBias });
      const next = steps.shift();
      if (!next) return { places: [] };
      if (next instanceof Error) throw next;
      return { places: next };
    },
  };
}

function extraction(overrides) {
  return {
    platform: "tiktok",
    url: "https://www.tiktok.com/@barlola/video/1",
    status: "ok",
    locationTag: null,
    caption: null,
    pinText: null,
    ...overrides,
  };
}

function deps(search, extra = {}) {
  return {
    searchText: search.searchText,
    cache: extra.cache || memoryCache(),
    Place: extra.Place || fakePlaceModel(),
    resolveCityId: extra.resolveCityId || (async () => cityId),
  };
}

describe("link lookup via Places", function () {
  it("stores a TikTok confirm on Place and points the lookup at that placeId", async function () {
    const search = scriptedSearch([[place("Bar Lola")]]);
    const PlaceModel = fakePlaceModel();
    const cache = memoryCache();
    const result = await lookupFromExtraction(extraction({
      locationTag: {
        name: "Bar Lola",
        address: "346 W 46th St, New York, NY 10036, USA",
        city: "New York",
        kind: "venue",
      },
      caption: "@barlolanyc is the place to be #nycdinner",
      pinText: "@barlolanyc is the place to be",
    }), deps(search, { Place: PlaceModel, cache }));

    expect(result.screen).to.equal("confirm");
    expect(search.calls[0].textQuery).to.equal("Bar Lola, 346 W 46th St, New York, NY 10036, USA");
    expect(result.lookup.platform).to.equal("TikTok");
    expect(result.lookup.status).to.equal("found");
    expect(result.lookup.placeId).to.equal(PlaceModel.created[0]._id);
    expect(result.lookup.googlePlaceId).to.equal(undefined);
    expect(PlaceModel.created[0]).to.include({
      cityId,
      googlePlaceId: "id-Bar Lola",
      name: "Bar Lola",
      categoryId: "food",
      neighborhood: "Manhattan",
      coordinatesSource: "places",
    });
    expect(PlaceModel.created[0].coordinates).to.deep.equal({ lat: 40.72, lng: -73.99 });
    expect(PlaceModel.created[0].formattedAddress).to.equal(undefined);
  });

  it("skips a venue tag whose city is not in the caption and stores each branch as a candidate", async function () {
    const search = scriptedSearch([[
      place("Pasta de Pasta", { id: "nyc-1" }),
      place("Pasta de Pasta", { id: "nyc-2" }),
    ]]);
    const result = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@pasta/video/2",
      locationTag: {
        name: "Pasta de Pasta",
        address: "221 Nguyen Thien Thuat, Nha Trang, Vietnam",
        city: "Nha Trang",
        kind: "venue",
      },
      caption: "Pasta de pasta was SO good #nycpasta",
      pinText: "Pasta de pasta was SO good",
    }), deps(search));

    expect(search.calls[0].textQuery).to.equal("Pasta de pasta was SO good");
    expect(result.screen).to.equal("suggested");
    expect(result.lookup.candidates.map((row) => row.bestMatch)).to.deep.equal([true, false]);
    expect(result.lookup.candidates[0].placeId).to.equal(result.places[0]._id);
    expect(result.lookup.candidates[0].name).to.equal(undefined);
  });

  it("uses an area tag as a circle bias and asks the city resolver for New York when the pin is a borough", async function () {
    const search = scriptedSearch([
      [place("Chinatown", { id: "area", location: { latitude: 40.715, longitude: -73.997 } })],
      [place("Lululala", {
        addressComponents: [
          { longText: "Brooklyn", types: ["sublocality_level_1", "sublocality"] },
          { longText: "Kings County", types: ["administrative_area_level_2"] },
        ],
      })],
    ]);
    const seen = [];
    const result = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@lulu/video/3",
      locationTag: { name: "Chinatown", address: "New York, United States", city: "", kind: "area" },
      caption: "the bowl at Lululala was $7",
      pinText: "Lululala 139 Hester st",
    }), deps(search, {
      resolveCityId: async (cityName) => {
        seen.push(cityName);
        return cityId;
      },
    }));

    expect(search.calls[1].textQuery).to.equal("Lululala 139 Hester st");
    expect(search.calls[1].locationBias.circle.radius).to.equal(NEIGHBORHOOD_RADIUS_M);
    expect(seen).to.deep.equal(["New York"]);
    expect(result.screen).to.equal("confirm");
    expect(result.lookup.googlePlaceId).to.equal(undefined);
  });

  it("uses a wider circle for a city-sized area tag", async function () {
    const search = scriptedSearch([
      [place("New York", { id: "city", location: { latitude: 40.71, longitude: -74 } })],
      [place("Ozakaya")],
    ]);
    await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@ozakaya/video/4",
      locationTag: { name: "New York", address: "United States", city: "", kind: "area" },
      caption: "hidden gem @Ozakaya",
    }), deps(search));

    expect(search.calls[1].locationBias.circle.radius).to.equal(CITY_RADIUS_M);
  });

  it("matches a pin that shares one distinctive word with Google's name", async function () {
    const search = scriptedSearch([[place("Orellana House")]]);
    const result = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@editsbybentley/video/7684929441222413598",
      caption: "everything at Casa Orellana is a good choice #dinnermadrid",
      pinText: "Casa Orellana",
    }), deps(search));

    expect(search.calls[0].textQuery).to.equal("Casa Orellana");
    expect(result.screen).to.equal("confirm");
    expect(result.places[0].name).to.equal("Orellana House");
  });

  it("does not count venue words, or words shared with the whole caption", async function () {
    const search = scriptedSearch([
      [place("Coffee House Roasters")],
      [place("Downtown Diner")],
    ]);
    const result = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@coffee/video/9",
      caption: "loved the vibe downtown",
      pinText: "The Coffee House",
    }), deps(search));

    expect(search.calls).to.have.length(2);
    expect(result.screen).to.equal("manual");
  });

  it("does not write a lookup when the results are not a match, the post is unavailable, or it is a list", async function () {
    const unrelated = scriptedSearch([[place("Diner 24 NYC"), place("Rosemary's East")]]);
    const unrelatedCache = memoryCache();
    const noMatch = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@year/video/6",
      caption: "another year of eating",
    }), deps(unrelated, { cache: unrelatedCache }));

    const blocked = scriptedSearch([]);
    const unavailable = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@x/video/7",
      status: "unavailable",
      caption: "Bar Lola",
    }), deps(blocked));

    const listed = scriptedSearch([]);
    const listResult = await lookupFromExtraction(extraction({
      url: "https://www.tiktok.com/@list/video/8",
      caption: "Here are my top 10 food spots. 10. one 9. two 8. three",
    }), deps(listed));

    expect(noMatch.screen).to.equal("manual");
    expect(unavailable.screen).to.equal("manual");
    expect(listResult.screen).to.equal("manual");
    expect(unrelatedCache.rows.size).to.equal(0);
    expect(blocked.calls).to.have.length(0);
    expect(listed.calls).to.have.length(0);
  });

  it("reuses the cached row and does not call Google or create another place", async function () {
    const search = scriptedSearch([[place("Bar Lola")]]);
    const PlaceModel = fakePlaceModel();
    const cache = memoryCache();
    const input = extraction({
      locationTag: { name: "Bar Lola", address: "346 W 46th St", city: "New York", kind: "venue" },
      caption: "dinner in New York",
    });
    const options = deps(search, { Place: PlaceModel, cache });

    await lookupFromExtraction(input, options);
    const again = await lookupFromExtraction(input, options);

    expect(search.calls).to.have.length(1);
    expect(PlaceModel.created).to.have.length(1);
    expect(again.fromCache).to.equal(true);
    expect(again.places).to.deep.equal([]);
  });

  it("does not cache a Places failure or a match that has no city id", async function () {
    const timedOut = scriptedSearch([
      new PlacesError("The place search took too long.", { reason: "timeout" }),
    ]);
    const timeoutCache = memoryCache();
    try {
      await lookupFromExtraction(extraction({ caption: "Bar Lola in New York" }), deps(timedOut, { cache: timeoutCache }));
      expect.fail("timeout should throw");
    } catch (err) {
      expect(err.reason).to.equal("timeout");
    }

    const search = scriptedSearch([[place("Bar Lola")]]);
    const cache = memoryCache();
    try {
      await lookupFromExtraction(extraction({
        locationTag: { name: "Bar Lola", address: "346 W 46th St", city: "New York", kind: "venue" },
        caption: "dinner in New York",
      }), deps(search, { cache, resolveCityId: async () => null }));
      expect.fail("missing city should throw");
    } catch (err) {
      expect(err.reason).to.equal("city_required");
    }

    expect(timeoutCache.rows.size).to.equal(0);
    expect(cache.rows.size).to.equal(0);
  });
});