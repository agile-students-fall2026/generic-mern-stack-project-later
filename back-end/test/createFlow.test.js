const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const City = require("../models/city");
const Place = require("../models/place");
const demoData = require("../data/demoData");
const { CITY_RADIUS_M } = require("../logic/linkLookup");
const { insertFixtures } = require("./support/fixtures");
const { authHeader } = require("./helpers/authHeader");
const { tiktokPage, googlePlace, fakeWeb } = require("./helpers/fakeWeb");

describe("POST /api/links/lookup", function () {
  const madridUrl = "https://www.tiktok.com/@editsbybentley/video/7684929441222413598";
  const madridCaption = "everything at Casa Orellana is a good choice \u{1F4CD}Casa Orellana #dinnermadrid";
  const orellana = googlePlace({
    id: "g-orellana", name: "Orellana House", city: "Madrid", country: "Spain",
    lat: 40.4237, lng: -3.6953, neighborhood: "Justicia",
  });
  const realFetch = globalThis.fetch;
  const realKey = process.env.GOOGLE_PLACES_API_KEY;
  let web;

  function serve(options) {
    web = fakeWeb(options);
    globalThis.fetch = web.fetch;
  }

  function lookUp(url) {
    return request.execute(app).post("/api/links/lookup").set(authHeader()).send({ url });
  }

  beforeEach(function () {
    process.env.GOOGLE_PLACES_API_KEY = "test-key";
  });

  afterEach(function () {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = realKey;
  });

  it("finds the place in a city nobody has a list for, and creates that city", async function () {
    serve({ pages: { [madridUrl]: tiktokPage({ caption: madridCaption }) }, places: { "Casa Orellana": [orellana] } });

    const response = await lookUp(madridUrl);

    expect(response.status).to.equal(200);
    expect(response.body.status).to.equal("ok");
    expect(response.body.lookup).to.include({ url: madridUrl, platform: "TikTok", status: "found" });
    expect(response.body.candidates).to.deep.equal([]);

    const city = await City.findById(response.body.cityId).lean();
    expect(city).to.include({ name: "Madrid", country: "Spain" });
    expect(city.coordinates).to.deep.equal({ lat: 40.4237, lng: -3.6953 });
    const place = await Place.findById(response.body.lookup.placeId).lean();
    expect(place).to.include({ name: "Orellana House", neighborhood: "Justicia" });
  });

  it("reuses the stored lookup without asking Places again", async function () {
    const url = "https://www.tiktok.com/@editsbybentley/video/1";
    serve({ pages: { [url]: tiktokPage({ caption: madridCaption }) }, places: { "Casa Orellana": [orellana] } });

    const first = await lookUp(url);
    const second = await lookUp(url);

    expect(web.placesCalls).to.deep.equal(["Casa Orellana"]);
    expect(second.body).to.deep.equal(first.body);
  });

  it("returns ambiguous candidates and the city for Suggested Matches", async function () {
    const url = "https://www.tiktok.com/@pasta/video/2";
    const branch = (id, neighborhood) => googlePlace({
      id, name: "Pasta de Pasta", city: "Madrid", country: "Spain", lat: 40.41, lng: -3.7, neighborhood,
    });
    serve({
      pages: { [url]: tiktokPage({ caption: "\u{1F4CD}Pasta de Pasta #madrid" }) },
      places: { "Pasta de Pasta": [branch("g-pasta-1", "Sol"), branch("g-pasta-2", "Chueca")] },
    });

    const response = await lookUp(url);

    expect(response.body.lookup.status).to.equal("ambiguous");
    expect(response.body.lookup.keywords).to.include("pasta");
    expect(response.body.candidates.map((row) => [row.neighborhood, row.bestMatch])).to.deep.equal([
      ["Sol", true],
      ["Chueca", false],
    ]);
    expect(response.body.candidates[0]).to.include({ categoryId: "food", categoryLabel: "Food", subtitle: "Food - Sol" });
    const city = await City.findById(response.body.cityId).lean();
    expect(city.name).to.equal("Madrid");
  });

  it("offers manual search when the post is gone, nothing matches, Places fails, or it is not TikTok", async function () {
    const quiet = "https://www.tiktok.com/@quiet/video/3";
    serve({ pages: { [quiet]: tiktokPage({ caption: "\u{1F4CD}Nowhere Special" }) } });

    const gone = await lookUp("https://www.tiktok.com/@gone/video/4");
    const noMatch = await lookUp(quiet);
    delete process.env.GOOGLE_PLACES_API_KEY;
    const placesDown = await lookUp("https://www.tiktok.com/@quiet/video/3?again=1");
    const instagram = await lookUp("https://www.instagram.com/reel/paris-croissant");

    expect(gone.body).to.deep.equal({ status: "not_found", reason: "unavailable" });
    expect(noMatch.body).to.deep.equal({ status: "not_found", reason: "no_match" });
    expect(placesDown.body).to.deep.equal({ status: "not_found", reason: "missing_key" });
    expect(instagram.body).to.deep.equal({ status: "not_found", reason: "unsupported_platform" });
  });

  it("returns empty for a blank link and 400 when the body has no url string", async function () {
    const blank = await lookUp("   ");
    const missing = await request.execute(app).post("/api/links/lookup").set(authHeader()).send({});

    expect(blank.body).to.deep.equal({ status: "empty" });
    expect(missing.status).to.equal(400);
    expect(missing.body.error).to.equal("Send a link to look up.");
  });
});

describe("GET /api/places/:id/card", function () {
  let idOf;

  before(async function () {
    this.timeout(30000);
    const seed = await insertFixtures();
    idOf = (name, fixtureId) => String(seed[name][demoData[name].findIndex(({ id }) => id === fixtureId)]._id);
  });

  function getCard(placeFixture, { userFixture = "u_1", lookupId } = {}) {
    const query = lookupId ? `?lookupId=${lookupId}` : "";
    return request
      .execute(app)
      .get(`/api/places/${idOf("places", placeFixture)}/card${query}`)
      .set(authHeader(idOf("users", userFixture)));
  }

  it("returns the card, a null duplicate, and the sharing message", async function () {
    const response = await getCard("p_10");

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      placeId: idOf("places", "p_10"),
      name: "Septime",
      subtitle: "Food - Bastille",
      categoryId: "food",
      categoryLabel: "Food",
      neighborhood: "Bastille",
      cityId: idOf("cities", "c_paris"),
      cityName: "Paris",
      thumbnailUrl: "https://picsum.photos/seed/p10/400",
      platform: null,
      sourceTag: null,
      duplicate: null,
      sharingMessage: "Goes into your Paris list. Samantha and Tiffany will see it.",
    });
  });

  it("uses the link photo and platform when lookupId is sent", async function () {
    const response = await getCard("p_9", { lookupId: idOf("linkLookups", "lk_1") });

    expect(response.status).to.equal(200);
    expect(response.body.thumbnailUrl).to.equal("https://picsum.photos/seed/lk1/600");
    expect(response.body.sourceTag).to.equal("From TikTok");
    expect(response.body.sharingMessage).to.equal("Goes into your New York list.");
  });

  it("includes the saved row when the current user already saved the place", async function () {
    const response = await getCard("p_8");

    expect(response.status).to.equal(200);
    expect(response.body.duplicate.id).to.equal(idOf("savedPlaces", "sp_8"));
    expect(response.body.duplicate.placeId).to.equal(idOf("places", "p_8"));
  });

  it("still loads the card when the lookup id is unknown", async function () {
    const response = await getCard("p_10", { lookupId: "0123456789abcdef01234567" });

    expect(response.status).to.equal(200);
    expect(response.body.sourceTag).to.equal(null);
  });

  it("returns 404 for an unknown place and 400 for a bad lookup id", async function () {
    const missing = await request.execute(app).get("/api/places/0123456789abcdef01234567/card").set(authHeader());
    const notAnId = await request.execute(app).get("/api/places/p_missing/card").set(authHeader());
    const badLookup = await getCard("p_10", { lookupId: "lk_1" });

    expect(missing.status).to.equal(404);
    expect(missing.body).to.deep.equal({ error: "Place not found" });
    expect(notAnId.status).to.equal(404);
    expect(badLookup.status).to.equal(400);
    expect(badLookup.body.error).to.equal("Send the link id from the lookup.");
  });
});

describe("manual search", function () {
  const septime = googlePlace({
    id: "g-septime", name: "Septime", city: "Paris", country: "France",
    lat: 48.8533, lng: 2.3807, neighborhood: "Bastille",
  });
  const orellana = googlePlace({
    id: "g-orellana", name: "Orellana House", city: "Madrid", country: "Spain",
    lat: 40.4237, lng: -3.6953, neighborhood: "Justicia",
  });
  const realFetch = globalThis.fetch;
  const realKey = process.env.GOOGLE_PLACES_API_KEY;
  let idOf;
  let web;

  before(async function () {
    this.timeout(30000);
    const seed = await insertFixtures();
    idOf = (name, fixtureId) => String(seed[name][demoData[name].findIndex(({ id }) => id === fixtureId)]._id);
  });

  beforeEach(function () {
    process.env.GOOGLE_PLACES_API_KEY = "test-key";
    web = fakeWeb({
      places: { Septime: [septime], "Casa Orellana": [orellana], "Casa Orellana, Madrid": [orellana] },
    });
    globalThis.fetch = web.fetch;
  });

  afterEach(function () {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = realKey;
  });

  function get(path) {
    return request.execute(app).get(path).set(authHeader());
  }

  it("lists the stored cities for the suggestions, by name", async function () {
    const response = await get("/api/cities");

    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal([
      { id: idOf("cities", "c_nyc"), name: "New York", country: "United States" },
      { id: idOf("cities", "c_paris"), name: "Paris", country: "France" },
    ]);
  });

  it("searches around a stored city and stores each result as a Place", async function () {
    const response = await get(`/api/cities/${idOf("cities", "c_paris")}/search?q=%20Septime%20`);

    expect(response.status).to.equal(200);
    expect(web.placesBodies[0].textQuery).to.equal("Septime");
    expect(web.placesBodies[0].locationBias.circle).to.deep.equal({
      center: { latitude: 48.8566, longitude: 2.3522 },
      radius: CITY_RADIUS_M,
    });
    const stored = await Place.findOne({ googlePlaceId: "g-septime" }).lean();
    expect(response.body).to.deep.equal([{
      placeId: String(stored._id),
      name: "Septime",
      subtitle: "Food - Bastille",
      categoryId: "food",
      categoryLabel: "Food",
      neighborhood: "Bastille",
      photoUrl: "",
      bestMatch: false,
    }]);
    expect(String(stored.cityId)).to.equal(idOf("cities", "c_paris"));
  });

  it("searches a new city by name, then around the center its first place gave it", async function () {
    const first = await get("/api/search?city=Madrid&q=Casa%20Orellana");
    const second = await get("/api/search?city=Madrid&q=Casa%20Orellana");

    expect(web.placesCalls).to.deep.equal(["Casa Orellana, Madrid", "Casa Orellana"]);
    expect(web.placesBodies[0].locationBias).to.equal(undefined);
    expect(web.placesBodies[1].locationBias.circle.center).to.deep.equal({ latitude: 40.4237, longitude: -3.6953 });
    expect(first.body.map((row) => row.name)).to.deep.equal(["Orellana House"]);
    expect(second.body).to.deep.equal(first.body);
    expect(await Place.countDocuments({ googlePlaceId: "g-orellana" })).to.equal(1);
    expect(await City.findOne({ name: "Madrid", country: "Spain" })).to.not.equal(null);
  });

  it("uses the stored city's center when the typed name matches it", async function () {
    const response = await get("/api/search?city=paris,%20FRANCE&q=Septime");

    expect(response.status).to.equal(200);
    expect(web.placesBodies[0].textQuery).to.equal("Septime");
    expect(web.placesBodies[0].locationBias.circle.radius).to.equal(CITY_RADIUS_M);
  });

  it("returns [] for blank text without calling Places, 404 for an unknown city, and 400 with no city", async function () {
    const blank = await get("/api/search?city=Paris&q=%20%20");
    const unknownCity = await get("/api/cities/0123456789abcdef01234567/search?q=food");
    const notAnId = await get("/api/cities/c_missing/search?q=food");
    const noCity = await get("/api/search?q=food");
    const blankCity = await get("/api/search?city=%20&q=food");

    expect(blank.body).to.deep.equal([]);
    expect(web.placesCalls).to.deep.equal([]);
    expect(unknownCity.status).to.equal(404);
    expect(unknownCity.body).to.deep.equal({ error: "City not found" });
    expect(notAnId.status).to.equal(404);
    expect(noCity.status).to.equal(400);
    expect(noCity.body.error).to.equal("Choose a city.");
    expect(blankCity.status).to.equal(400);
  });

  it("turns a Places failure into a short error without the key", async function () {
    delete process.env.GOOGLE_PLACES_API_KEY;
    const response = await get("/api/search?city=Madrid&q=Casa%20Orellana");

    expect(response.status).to.equal(503);
    expect(response.body).to.deep.equal({ error: "Places search is not configured." });
  });
});