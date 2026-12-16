const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const demoData = require("../data/demoData");
const List = require("../models/list");
const ListInvite = require("../models/listInvite");
const { authHeader } = require("./helpers/authHeader");
const { testDb } = require("./support/databaseHooks");
const { insertFixtures } = require("./support/fixtures");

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
describe("List member and outgoing invitation routes", function () {
  this.timeout(30000);

  let docs;
  let me; // u_1, the signed-in user
  let paris; // l_2, the list u_1 owns

  // The seed gives every fixture a fresh ObjectId, so look each one up by its fixture id
  const idOf = (collection, fixtureId) =>
    String(docs[collection][demoData[collection].findIndex((row) => row.id === fixtureId)]._id);

  const get = (path) => request.execute(app).get(`/api${path}`).set(authHeader(me));
  const send = (body, listId = paris, userId = me) =>
    request.execute(app).post(`/api/lists/${listId}/invites`).set(authHeader(userId)).send(body);
  const invitesFor = (listId) => ListInvite.find({ listId }).lean();

  beforeEach(async () => {
    await clearFixtures();
    docs = await insertFixtures();
    me = idOf("users", "u_1");
    paris = idOf("lists", "l_2");
  });

  afterEach(clearFixtures);

  it("returns members in list order with only their public display fields", async () => {
    const response = await get(`/lists/${paris}/members`);
    expect(response.status).to.equal(200);
    expect(response.body.map((member) => member.id))
      .to.deep.equal(["u_1", "u_2", "u_4"].map((id) => idOf("users", id)));
    for (const member of response.body) {
      expect(member).to.have.all.keys("id", "name", "username", "photoUrl");
    }
  });

  it("returns the screen's list metadata and friends who are not members", async () => {
    const response = await get(`/cities/${idOf("cities", "c_paris")}/invite-options`);
    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      status: "ready", cityId: idOf("cities", "c_paris"), cityName: "Paris", listId: paris,
      ownerId: me, currentUserId: me,
    });
    expect(response.body).not.to.have.any.keys("inviteCode", "invitePath");
    expect(response.body.members).to.deep.equal((await get(`/lists/${paris}/members`)).body);
    expect(response.body.friendsToInvite).to.have.length(1);
    expect(response.body.friendsToInvite[0]).to.include({ id: idOf("users", "u_5"), alreadyInvited: false });
    expect(response.body.friendsToInvite[0]).not.to.have.property("email");
  });

  it("returns 404 for unknown lists and lists the user has not joined", async () => {
    const newYork = idOf("lists", "l_1");
    for (const listId of [newYork, "missing", "000000000000000000000000"]) {
      expect((await get(`/lists/${listId}/members`)).status).to.equal(404);
      expect((await send({ toUserIds: [idOf("users", "u_5")] }, listId)).status).to.equal(404);
    }
    for (const cityId of [idOf("cities", "c_nyc"), "missing"]) {
      expect((await get(`/cities/${cityId}/invite-options`)).status).to.equal(404);
    }
    expect(await invitesFor(paris)).to.have.length(0);
  });

  it("records pending invites from the signed-in user and marks them in the next read", async () => {
    const arjun = idOf("users", "u_5");
    const response = await send({ toUserIds: [arjun], fromUserId: idOf("users", "u_3") });
    expect(response.status).to.equal(200);
    expect(response.body.ok).to.equal(true);
    expect(response.body.created).to.have.length(1);
    const [invite] = response.body.created;
    expect(invite).to.include({ listId: paris, fromUserId: me, toUserId: arjun, status: "pending" });
    expect(invite.id).to.be.a("string");
    expect(Number.isNaN(Date.parse(invite.createdAt))).to.equal(false);

    const [saved] = await invitesFor(paris);
    expect(String(saved._id)).to.equal(invite.id);
    expect((await List.findById(paris)).memberIds.map(String)).not.to.include(arjun);

    const options = await get(`/cities/${idOf("cities", "c_paris")}/invite-options`);
    expect(options.body.friendsToInvite[0].alreadyInvited).to.equal(true);
  });

  it("shows the invite in the invited user's inbox", async () => {
    await send({ toUserIds: [idOf("users", "u_5")] });
    const inbox = await request.execute(app).get("/api/invites").set(authHeader(idOf("users", "u_5")));
    expect(inbox.status).to.equal(200);
    expect(JSON.stringify(inbox.body)).to.include("Paris");
  });

  it("rejects empty, malformed and mixed invalid batches without partial writes", async () => {
    const arjun = idOf("users", "u_5");
    const john = idOf("users", "u_3"); // not a friend of u_1
    for (const body of [{}, { toUserIds: [] }, { toUserIds: arjun },
      { toUserIds: [null] }, { toUserIds: [" "] }, { toUserIds: [arjun, "missing"] },
      { toUserIds: [arjun, john] }]) {
      expect((await send(body)).status).to.equal(400);
      expect(await invitesFor(paris)).to.have.length(0);
    }
  });

  it("skips members and deduplicates repeated recipients, retries and concurrent submissions", async () => {
    const arjun = idOf("users", "u_5");
    const samantha = idOf("users", "u_2"); // already a member
    const responses = await Promise.all([
      send({ toUserIds: [arjun, arjun, samantha] }),
      send({ toUserIds: [arjun] }),
    ]);
    expect(responses.map((response) => response.status)).to.deep.equal([200, 200]);
    expect(responses.flatMap((response) => response.body.created)).to.have.length(1);
    expect((await send({ toUserIds: [arjun] })).body).to.deep.equal({ ok: true, created: [] });
    expect(await invitesFor(paris)).to.have.length(1);
  });

  it("allows another invite after a decline, with a distinct id", async () => {
    const arjun = idOf("users", "u_5");
    const first = await send({ toUserIds: [arjun] });
    await ListInvite.updateOne({ _id: first.body.created[0].id }, { status: "declined" });
    const second = await send({ toUserIds: [arjun] });
    expect(second.body.created).to.have.length(1);
    expect(second.body.created[0].id).not.to.equal(first.body.created[0].id);
  });

  it("finds the user's own list when they belong to no other list for that city", async () => {
    const nyc = idOf("cities", "c_nyc");
    const created = await List.create({
      cityId: nyc, ownerId: me, memberIds: [me], inviteCode: "NYC-ME01",
    });
    const response = await get(`/cities/${nyc}/invite-options`);
    expect(response.status).to.equal(200);
    expect(response.body.listId).to.equal(String(created._id));
    expect(response.body.members.map((member) => member.id)).to.deep.equal([me]);
  });
});
