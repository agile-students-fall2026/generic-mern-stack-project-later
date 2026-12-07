const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const City = require("../models/city");
const List = require("../models/list");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const { insertFixtures } = require("./support/fixtures");
const { authHeader } = require("./helpers/authHeader");

const parisAddress = [
  { longText: "Paris", types: ["locality", "political"] },
  { longText: "France", types: ["country", "political"] },
];
const nycAddress = [
  { longText: "New York", types: ["locality", "political"] },
  { longText: "United States", types: ["country", "political"] },
];

describe("POST /api/saved-places", function () {
  let me, paris, nyc, parisList, septime, katz, merci, mamiche;

  before(async function () {
    this.timeout(30000);
    const seed = await insertFixtures();
    me = seed.users.find((user) => user.username === "siyona");
    paris = seed.cities.find((city) => city.name === "Paris");
    nyc = seed.cities.find((city) => city.name === "New York");
    parisList = seed.lists.find((list) => list.ownerId.equals(me._id));
    septime = seed.places.find((place) => place.name === "Septime");
    katz = seed.places.find((place) => place.name === "Katz's Delicatessen");
    merci = seed.places.find((place) => place.name === "Merci");
    mamiche = seed.places.find((place) => place.name === "Mamiche");

    await Place.updateOne({ _id: septime._id }, { addressComponents: parisAddress });
    await Place.updateOne({ _id: katz._id }, { addressComponents: nycAddress });
    await Place.updateOne({ _id: merci._id }, { addressComponents: parisAddress });
  });

  function savePlace(body) {
    return request.execute(app).post("/api/saved-places").set(authHeader(String(me._id))).send(body);
  }

  it("saves onto the list the user already has for that city", async function () {
    const response = await savePlace({ placeId: String(septime._id) });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      ok: true,
      placeId: String(septime._id),
      placeName: "Septime",
      cityId: String(paris._id),
      cityName: "Paris",
      listId: String(parisList._id),
    });
    const saved = await SavedPlace.findById(response.body.savedPlaceId);
    expect(saved.listId.equals(parisList._id)).to.equal(true);
    expect(saved.sourcePlatform).to.equal("TikTok");
  });

  it("creates a list when the user has none in that city, and reuses the city", async function () {
    const before = await List.countDocuments({ cityId: nyc._id, memberIds: me._id });
    const response = await savePlace({
      placeId: String(katz._id),
      lookup: {
        platform: "TikTok",
        url: "https://www.tiktok.com/@nyceats/video/7301",
        thumbnailUrl: "https://picsum.photos/seed/lk1/600",
      },
    });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      ok: true,
      placeId: String(katz._id),
      placeName: "Katz's Delicatessen",
      cityId: String(nyc._id),
      cityName: "New York",
    });
    expect(before).to.equal(0);

    const list = await List.findById(response.body.listId);
    expect(list.cityId.equals(nyc._id)).to.equal(true);
    expect(list.ownerId.equals(me._id)).to.equal(true);
    expect(list.memberIds.map(String)).to.deep.equal([String(me._id)]);

    const saved = await SavedPlace.findById(response.body.savedPlaceId);
    expect(saved.sourcePlatform).to.equal("TikTok");
    expect(saved.sourceUrl).to.equal("https://www.tiktok.com/@nyceats/video/7301");
    expect(saved.thumbnailUrl).to.equal("https://picsum.photos/seed/lk1/600");
  });

  it("treats a NYC borough with no locality as New York", async function () {
    const place = await Place.create({
      cityId: paris._id,
      name: "Ozakaya",
      categoryId: "food",
      addressComponents: [
        { longText: "Brooklyn", types: ["sublocality_level_1", "sublocality"] },
        { longText: "Kings County", types: ["administrative_area_level_2", "political"] },
        { longText: "United States", types: ["country", "political"] },
      ],
    });

    const response = await savePlace({ placeId: String(place._id) });

    expect(response.status).to.equal(200);
    expect(response.body.cityId).to.equal(String(nyc._id));
    expect(response.body.cityName).to.equal("New York");
    expect(await City.countDocuments({ name: "New York", country: "United States" })).to.equal(1);
    expect(await City.countDocuments({ name: "Brooklyn" })).to.equal(0);
    const updated = await Place.findById(place._id);
    expect(updated.cityId.equals(nyc._id)).to.equal(true);
  });

  it("creates the city and the list when neither exists yet", async function () {
    const place = await Place.create({
      cityId: paris._id,
      name: "Time Out Market",
      categoryId: "food",
      addressComponents: [
        { longText: "Lisbon", types: ["locality", "political"] },
        { longText: "Portugal", types: ["country", "political"] },
      ],
    });

    const response = await savePlace({ placeId: String(place._id) });
    const city = await City.findOne({ name: "Lisbon", country: "Portugal" });
    const list = await List.findById(response.body.listId);

    expect(response.status).to.equal(200);
    expect(response.body.cityId).to.equal(String(city._id));
    expect(list.ownerId.equals(me._id)).to.equal(true);
    expect(list.memberIds.map(String)).to.deep.equal([String(me._id)]);
  });

  it("returns a duplicate flag and does not add the place again", async function () {
    const before = await SavedPlace.countDocuments({ placeId: merci._id });
    const existing = await SavedPlace.findOne({ placeId: merci._id, listId: parisList._id });
    const response = await savePlace({ placeId: String(merci._id) });

    expect(response.status).to.equal(409);
    expect(response.body).to.deep.equal({
      ok: false,
      reason: "duplicate",
      savedPlaceId: String(existing._id),
      placeId: String(merci._id),
      duplicate: true,
      error: "This place is already on your list.",
    });
    expect(await SavedPlace.countDocuments({ placeId: merci._id })).to.equal(before);
  });

  it("returns 400 when the address has no locality and country", async function () {
    const response = await savePlace({ placeId: String(mamiche._id) });

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({ error: "This place has no city in its address." });
  });

  it("returns 404 for an unknown place", async function () {
    const response = await savePlace({ placeId: "p_missing" });

    expect(response.status).to.equal(404);
    expect(response.body).to.deep.equal({ error: "Place not found" });
  });

  it("returns 400 when placeId is missing or the lookup is invalid", async function () {
    const before = await SavedPlace.countDocuments();
    const missing = await savePlace({});
    const badLookup = await savePlace({ placeId: String(mamiche._id), lookup: "TikTok" });
    const badPlatform = await savePlace({
      placeId: String(mamiche._id),
      lookup: { platform: "YouTube" },
    });

    expect(missing.status).to.equal(400);
    expect(badLookup.status).to.equal(400);
    expect(badPlatform.status).to.equal(400);
    expect(missing.body.error).to.be.a("string");
    expect(await SavedPlace.countDocuments()).to.equal(before);
  });
});
