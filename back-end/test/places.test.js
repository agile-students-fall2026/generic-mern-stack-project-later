const { expect } = require("chai");
const { request } = require("chai-http");
const mongoose = require("mongoose");
const app = require("../app");
const demoData = require("../data/demoData");
const Place = require("../models/place");
const { authHeader } = require("./helpers/authHeader");
const { testDb } = require("./support/databaseHooks");
const { insertFixtures } = require("./support/fixtures");

// The test database only empties between files, so clear the fixture collections around each test
const FIXTURE_COLLECTIONS = [
  "users", "friendships", "friendRequests", "cities", "places", "lists",
  "listInvites", "savedPlaces", "votes", "visits", "linkLookups",
];
async function clearFixtures() {
  for (const name of FIXTURE_COLLECTIONS) await testDb().collection(name).deleteMany({});
}

describe("Place routes", function () {
  this.timeout(30000);

  let docs;
  let me; // u_1

  // Fixtures get fresh ObjectIds, so look them up by fixture id
  const rowOf = (collection, fixtureId) =>
    docs[collection][demoData[collection].findIndex((row) => row.id === fixtureId)];
  const idOf = (collection, fixtureId) => rowOf(collection, fixtureId)._id;

  const getPlace = (id) => request.execute(app).get(`/api/places/${id}`).set(authHeader(String(me)));
  const patchPlace = (id, body, userId = me) =>
    request.execute(app).patch(`/api/places/${id}`).set(authHeader(String(userId))).send(body);
  const goodEdit = { name: "Hacked", categoryId: "food", neighborhood: "Anywhere" };

  beforeEach(async function () {
    await clearFixtures();
    docs = await insertFixtures();
    me = idOf("users", "u_1");
  });

  afterEach(clearFixtures);

  describe("GET /api/places/:id", function () {
    it("returns the detail for a saved place, with who saved it", async function () {
      // p_6 Sacré-Cœur is saved on the Paris list as sp_6 by u_2.
      const response = await getPlace(idOf("places", "p_6"));

      expect(response.status).to.equal(200);
      expect(response.body).to.include({
        id: String(idOf("places", "p_6")),
        cityId: String(idOf("cities", "c_paris")),
        cityName: "Paris",
        name: "Sacré-Cœur",
        categoryId: "viewpoint",
        categoryLabel: "Viewpoint",
        neighborhood: "Montmartre",
        sourcePlatform: "TikTok",
        savedPlaceId: String(idOf("savedPlaces", "sp_6")),
      });
      expect(response.body.savedBy).to.have.all.keys("id", "name", "username", "photoUrl");
      expect(response.body.savedBy.id).to.equal(String(idOf("users", "u_2")));
    });

    it("returns null saved fields for a place nobody has saved", async function () {
      // p_12 Mamiche exists but isn't on any list.
      const response = await getPlace(idOf("places", "p_12"));

      expect(response.status).to.equal(200);
      expect(response.body).to.include({ savedPlaceId: null, sourcePlatform: null, savedBy: null });
      expect(response.body.name).to.equal(rowOf("places", "p_12").name);
    });

    it("says canEdit only for a member of a list that has the place saved", async function () {
      // p_6 is saved on the Paris list (u_1 is a member); p_1 is saved on the New York list
      // (u_1 is not); p_12 is saved nowhere.
      expect((await getPlace(idOf("places", "p_6"))).body.canEdit).to.equal(true);
      expect((await getPlace(idOf("places", "p_1"))).body.canEdit).to.equal(false);
      expect((await getPlace(idOf("places", "p_12"))).body.canEdit).to.equal(false);
    });

    it("returns 404 for an unknown place or an id that isn't a real id", async function () {
      for (const id of [String(new mongoose.Types.ObjectId()), "p_missing"]) {
        const response = await getPlace(id);
        expect(response.status).to.equal(404);
        expect(response.body).to.deep.equal({ error: "Place not found" });
      }
    });

    it("needs a login", async function () {
      const response = await request.execute(app).get(`/api/places/${idOf("places", "p_6")}`);
      expect(response.status).to.equal(401);
    });
  });

  describe("PATCH /api/places/:id", function () {
    it("updates the place, returns the new detail and saves it in the database", async function () {
      const id = idOf("places", "p_7");
      const response = await patchPlace(id, {
        name: "  Du Pain  ",
        categoryId: "shopping",
        neighborhood: " 10th ",
      });

      expect(response.status).to.equal(200);
      expect(response.body).to.include({
        id: String(id),
        name: "Du Pain",
        categoryId: "shopping",
        categoryLabel: "Shopping",
        neighborhood: "10th",
      });

      // Read it from the database, not the response
      const stored = await Place.findById(id);
      expect(stored.name).to.equal("Du Pain");
      expect(stored.categoryId).to.equal("shopping");
      expect(stored.neighborhood).to.equal("10th");
      expect((await getPlace(id)).body.name).to.equal("Du Pain");
    });

    it("returns 400 for a bad category, empty name, or missing fields", async function () {
      const id = idOf("places", "p_7");
      const before = await Place.findById(id);

      const badCategory = await patchPlace(id, { name: "X", categoryId: "pizza", neighborhood: "" });
      const emptyName = await patchPlace(id, { name: "   ", categoryId: "food", neighborhood: "" });
      const missing = await patchPlace(id, {});
      const badNeighborhood = await patchPlace(id, { name: "X", categoryId: "food", neighborhood: 5 });

      expect(badCategory.body.error).to.equal("Pick a category from the list.");
      expect(emptyName.body.error).to.equal("Give the place a name.");
      expect(badNeighborhood.body.error).to.equal("The neighborhood has to be text.");
      for (const response of [badCategory, emptyName, missing, badNeighborhood]) {
        expect(response.status).to.equal(400);
        expect(response.body.error).to.be.a("string");
      }
      const after = await Place.findById(id);
      expect(after.name).to.equal(before.name);
      expect(after.categoryId).to.equal(before.categoryId);
    });

    it("returns 403 and changes nothing for a user on none of the lists that saved the place", async function () {
      const id = idOf("places", "p_1"); // New York list only, and u_1 isn't on it
      const before = await Place.findById(id);
      const response = await patchPlace(id, goodEdit);

      expect(response.status).to.equal(403);
      expect(response.body.error).to.be.a("string");
      const after = await Place.findById(id);
      expect(after.name).to.equal(before.name);
      expect(after.categoryId).to.equal(before.categoryId);
      expect(after.neighborhood).to.equal(before.neighborhood);
    });

    it("returns 403 for a place nobody has saved", async function () {
      const id = idOf("places", "p_12");
      const before = await Place.findById(id);
      expect((await patchPlace(id, goodEdit)).status).to.equal(403);
      expect((await Place.findById(id)).name).to.equal(before.name);
    });

    it("checks access before the fields, and lets a member of the other list edit its own place", async function () {
      // An outsider with a bad body still gets 403, not 400
      expect((await patchPlace(idOf("places", "p_1"), {})).status).to.equal(403);
      // u_3 owns the New York list, so p_1 is theirs to edit
      const response = await patchPlace(idOf("places", "p_1"), goodEdit, idOf("users", "u_3"));
      expect(response.status).to.equal(200);
      expect(response.body).to.include({ name: "Hacked", canEdit: true });
    });

    it("returns 404 for an unknown place", async function () {
      const body = { name: "X", categoryId: "food", neighborhood: "" };
      for (const id of [String(new mongoose.Types.ObjectId()), "p_missing"]) {
        const response = await patchPlace(id, body);
        expect(response.status).to.equal(404);
        expect(response.body).to.deep.equal({ error: "Place not found" });
      }
    });
  });
});
