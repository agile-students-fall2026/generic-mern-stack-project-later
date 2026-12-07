const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const demoData = require("../data/demoData");
const User = require("../models/User");
const { authHeader } = require("./helpers/authHeader");
const { testDb } = require("./support/databaseHooks");
const { insertFixtures } = require("./support/fixtures");

const { categories, savedPlaces, visits } = demoData;

// The test database only empties itself between test files, so this file clears the
// collections the fixtures fill around each test.
const FIXTURE_COLLECTIONS = [
  "users", "friendships", "friendRequests", "cities", "places", "lists",
  "listInvites", "savedPlaces", "votes", "visits", "linkLookups",
];
async function clearFixtures() {
  for (const name of FIXTURE_COLLECTIONS) await testDb().collection(name).deleteMany({});
}

// These run against the later-test database (see MONGODB_URI_TEST in back-end/.env).
describe("Profile routes", function () {
  this.timeout(30000);

  let docs;
  let me; // u_1, the signed-in user
  let other; // u_2

  // The seed gives every fixture a fresh ObjectId, so look each one up by its fixture id
  const idOf = (collection, fixtureId) =>
    String(docs[collection][demoData[collection].findIndex((row) => row.id === fixtureId)]._id);

  const get = (path, userId = me) => request.execute(app).get(path).set(authHeader(userId));
  const patchMe = (body) => request.execute(app).patch("/api/users/me").set(authHeader(me)).send(body);
  const stored = () => User.findById(me).lean();

  beforeEach(async () => {
    await clearFixtures();
    docs = await insertFixtures();
    me = idOf("users", "u_1");
    other = idOf("users", "u_2");
  });

  afterEach(clearFixtures);

  it("GET /me returns the signed-in user's profile, interest labels, stats, and cities", async () => {
    const meFixture = demoData.users.find((user) => user.id === "u_1");
    const response = await get("/api/users/me");

    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({
      id: me,
      name: meFixture.name,
      username: meFixture.username,
      photoUrl: meFixture.photoUrl,
      interests: meFixture.interests
        .map((id) => categories.find((category) => category.id === id)?.label)
        .filter(Boolean),
      stats: {
        placesSaved: savedPlaces.filter((saved) => saved.savedBy === "u_1").length,
        cityLists: 1,
        placesVisited: visits.filter((visit) => visit.userId === "u_1").length,
      },
      cities: [{
        id: idOf("cities", "c_paris"),
        name: "Paris",
        placeCount: savedPlaces.filter((saved) => saved.listId === "l_2").length,
      }],
    });
  });

  it("GET /me describes whoever is signed in, not a fixed demo user", async () => {
    const response = await get("/api/users/me", other);
    expect(response.status).to.equal(200);
    expect(response.body.id).to.equal(other);
    expect(response.body.username).to.equal("samantha");
  });

  it("GET /:id returns the requested user's public profile", async () => {
    const response = await get(`/api/users/${other}`);
    expect(response.status).to.equal(200);
    expect(response.body).to.have.all.keys(
      "id", "name", "username", "photoUrl", "interests", "stats", "cities"
    );
    expect(response.body).to.include({ id: other, username: "samantha" });
  });

  it("GET /:id returns 404 for an unknown or malformed user id", async () => {
    for (const id of ["no-such-user", "000000000000000000000000"]) {
      expect((await get(`/api/users/${id}`)).status).to.equal(404);
    }
  });

  it("PATCH /me updates all three fields, saves them, and returns the saved profile", async () => {
    const photoUrl = "https://example.com/photo.jpg";
    const response = await patchMe({ name: "  New Name  ", username: "  Updated_157  ", photoUrl });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({ id: me, name: "New Name", username: "updated_157", photoUrl });
    expect((await get("/api/users/me")).body).to.deep.equal(response.body);
    expect(await stored()).to.include({ name: "New Name", username: "updated_157", photoUrl });
  });

  it("PATCH /me allows a single field and keeps omitted fields", async () => {
    const before = await stored();
    const response = await patchMe({ name: "Updated Name" });
    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      name: "Updated Name", username: before.username, photoUrl: before.photoUrl,
    });
  });

  it("PATCH /me allows the user's own handle and preserves an empty photo", async () => {
    const before = await stored();
    const response = await patchMe({ username: before.username.toUpperCase(), photoUrl: "" });
    expect(response.status).to.equal(200);
    expect(response.body.username).to.equal(before.username);
    expect(response.body.photoUrl).to.equal(before.photoUrl);
  });

  it("PATCH /me returns 409 for a taken username and applies no partial edit", async () => {
    const before = await stored();
    const response = await patchMe({ name: "Should stay unchanged", username: "  SAMANTHA  " });
    expect(response.status).to.equal(409);
    expect(response.body.error).to.equal("That username is taken.");
    expect(await stored()).to.deep.equal(before);
  });

  it("PATCH /me rejects invalid fields before applying changes", async () => {
    const before = await stored();
    for (const body of [{ name: " " }, { username: 42 }, { username: "no spaces" },
      { username: "ab" }, { name: "New", photoUrl: false }]) {
      expect((await patchMe(body)).status).to.equal(400);
      expect(await stored()).to.deep.equal(before);
    }
  });

  it("PATCH /me saves interests and discoverability", async () => {
    const response = await patchMe({ interests: ["nightlife", "food", "food"], discoverability: "nobody" });
    expect(response.status).to.equal(200);
    expect(response.body.interests).to.deep.equal(["Nightlife", "Food"]);
    const after = await stored();
    expect(after.interests).to.deep.equal(["nightlife", "food"]);
    expect(after.settings.discoverability).to.equal("nobody");
  });

  it("PATCH /me rejects unknown interests, bad discoverability and oversized photos", async () => {
    const before = await stored();
    for (const body of [{ interests: ["food", "nope"] }, { interests: "food" },
      { discoverability: "everybody" }, { photoUrl: "x".repeat(100001) }]) {
      expect((await patchMe(body)).status).to.equal(400);
      expect(await stored()).to.deep.equal(before);
    }
  });

  it("PATCH /me only updates allowed fields on the current user", async () => {
    const before = await stored();
    const response = await patchMe({ id: other, passwordHash: "ignored", email: "x@example.com", name: "Edited Name" });
    expect(response.status).to.equal(200);
    expect(response.body).to.include({ id: me, name: "Edited Name" });
    expect(response.body).not.to.have.property("password");
    expect(response.body).not.to.have.property("passwordHash");
    const after = await User.findById(me).select("+passwordHash").lean();
    expect(after.email).to.equal(before.email);
    expect(after.passwordHash).not.to.equal("ignored");
  });
});
