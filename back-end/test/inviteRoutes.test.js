const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const demoData = require("../data/demoData");
const List = require("../models/list");
const ListInvite = require("../models/listInvite");
const { authHeader } = require("./helpers/authHeader");
const { testDb } = require("./support/databaseHooks");
const { insertFixtures } = require("./support/fixtures");

// Every collection the fixtures fill. The test database only empties itself between
// test files, so this file clears them around each test.
const FIXTURE_COLLECTIONS = [
  "users", "friendships", "friendRequests", "cities", "places", "lists",
  "listInvites", "savedPlaces", "votes", "visits", "linkLookups",
];
async function clearFixtures() {
  for (const name of FIXTURE_COLLECTIONS) await testDb().collection(name).deleteMany({});
}

// These run against the later-test database (see MONGODB_URI_TEST in back-end/.env).
describe("Invitation routes", function () {
  this.timeout(30000);

  let docs;
  let me; // the user the invite is sent to (u_1)
  let sender; // u_3
  let list; // l_1, the New York list
  let invite; // li_1

  // The seed gives every fixture a fresh ObjectId, so look each one up by its fixture id
  const idOf = (collection, fixtureId) =>
    docs[collection][demoData[collection].findIndex((row) => row.id === fixtureId)]._id;

  const inbox = (userId = me) =>
    request.execute(app).get("/api/invites").set(authHeader(String(userId)));
  const respond = (id, body, userId = me) =>
    request.execute(app).post(`/api/invites/${id}/respond`).set(authHeader(String(userId))).send(body);
  const members = async () => (await List.findById(list)).memberIds.map(String);

  beforeEach(async function () {
    await clearFixtures();
    docs = await insertFixtures();
    me = idOf("users", "u_1");
    sender = idOf("users", "u_3");
    list = idOf("lists", "l_1");
    invite = idOf("listInvites", "li_1");
  });

  afterEach(clearFixtures);

  it("returns only my pending invites, with the fields used by the inbox", async function () {
    // Invites that shouldn't show up: one I already declined, one sent to someone else
    await ListInvite.create({ listId: list, fromUserId: sender, toUserId: me, status: "declined" });
    await ListInvite.create({ listId: list, fromUserId: me, toUserId: sender });

    const city = docs.cities[demoData.cities.findIndex((item) => item.id === "c_nyc")];
    const senderRow = docs.users[demoData.users.findIndex((item) => item.id === "u_3")];
    const result = await inbox();

    expect(result.status).to.equal(200);
    expect(result.body).to.deep.equal([{
      id: String(invite),
      cityId: String(city._id),
      cityName: city.name,
      sender: {
        id: String(sender),
        name: senderRow.name,
        username: senderRow.username,
        photoUrl: senderRow.photoUrl,
      },
      placeCount: demoData.savedPlaces.filter((saved) => saved.listId === "l_1").length,
      memberCount: 4,
    }]);
  });

  it("accepts an invite, adds me to the list, and removes it from the inbox", async function () {
    const result = await respond(invite, { response: "accept" });

    expect(result.status).to.equal(200);
    expect(result.body).to.deep.equal({ ok: true, cityId: String((await List.findById(list)).cityId) });
    expect((await ListInvite.findById(invite)).status).to.equal("accepted");
    expect(await members()).to.include(String(me));
    expect((await inbox()).body).to.deep.equal([]);
  });

  it("declines an invite and leaves the members unchanged", async function () {
    const before = await members();
    const result = await respond(invite, { response: "decline" });

    expect(result.status).to.equal(200);
    expect((await ListInvite.findById(invite)).status).to.equal("declined");
    expect(await members()).to.deep.equal(before);
    expect((await inbox()).body).to.deep.equal([]);
  });

  it("keeps the invite pending after an invalid or missing response", async function () {
    for (const body of [{ response: "maybe" }, {}, { response: true }]) {
      const result = await respond(invite, body);
      expect(result.status).to.equal(400);
      expect(result.body.error).to.equal("Unknown response.");
    }
    expect((await ListInvite.findById(invite)).status).to.equal("pending");
    expect(await members()).not.to.include(String(me));
  });

  it("returns 400 for an id that isn't a real invite id", async function () {
    const result = await respond("no-such-invite", { response: "accept" });
    expect(result.status).to.equal(400);
  });

  it("returns 404 for an unknown invite or another user's invite", async function () {
    const someoneElse = await ListInvite.create({ listId: list, fromUserId: me, toUserId: sender });
    for (const id of [String(docs.users[0]._id), String(someoneElse._id)]) {
      expect((await respond(id, { response: "accept" })).status).to.equal(404);
    }
    expect((await ListInvite.findById(someoneElse)).status).to.equal("pending");
    expect(await members()).not.to.include(String(me));
  });

  it("doesn't add me twice, and a repeated response is a 404", async function () {
    await List.updateOne({ _id: list }, { $addToSet: { memberIds: me } });

    expect((await respond(invite, { response: "accept" })).status).to.equal(200);
    expect((await respond(invite, { response: "decline" })).status).to.equal(404);
    expect((await ListInvite.findById(invite)).status).to.equal("accepted");
    expect((await members()).filter((id) => id === String(me))).to.have.length(1);
  });

  it("needs a login", async function () {
    expect((await request.execute(app).get("/api/invites")).status).to.equal(401);
    const result = await request.execute(app).post(`/api/invites/${invite}/respond`).send({ response: "accept" });
    expect(result.status).to.equal(401);
  });
});
