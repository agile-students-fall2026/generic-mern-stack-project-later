const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { Types } = require("mongoose");
const fixtures = require("../data/demoData");
const { buildSeed } = require("../scripts/seedData");
const { seedDatabase } = require("../scripts/seed");

describe("Atlas demo seed", () => {
  let seed;
  before(async () => { seed = await buildSeed(); });

  it("maps the documented collections and preserves references across them", () => {
    const expected = ["users", "friendships", "friendRequests", "cities", "places", "lists",
      "listInvites", "savedPlaces", "votes", "visits", "linkLookups"];
    assert.deepEqual(Object.keys(seed).sort(), expected.sort());
    for (const name of expected) {
      assert.equal(seed[name].length, fixtures[name].length);
      for (const row of seed[name]) {
        assert.ok(row._id instanceof Types.ObjectId);
        assert.ok(!Object.hasOwn(row, "id"));
      }
    }
    const expectedId = (collection, id) => seed[collection][fixtures[collection].findIndex(row => row.id === id)]._id;
    assert.ok(seed.lists[0].cityId.equals(expectedId("cities", fixtures.lists[0].cityId)));
    assert.ok(seed.savedPlaces[0].listId.equals(seed.lists[0]._id));
    assert.ok(seed.votes[0].savedPlaceId.equals(seed.savedPlaces[0]._id));
    const candidates = seed.linkLookups.find(row => row.status === "ambiguous").candidates;
    assert.ok(candidates.every(row => seed.places.some(place => place._id.equals(row.placeId))));
  });

  it("hashes demo passwords, converts dates, and keeps authored coordinates", async () => {
    assert.ok(!Object.hasOwn(seed.users[0], "password"));
    assert.ok(await bcrypt.compare(fixtures.users[0].password, seed.users[0].passwordHash));
    assert.ok(seed.users[0].createdAt instanceof Date);
    assert.ok(seed.savedPlaces[0].savedAt instanceof Date);
    assert.equal(seed.places[0].coordinatesSource, "authored");
    for (const { userIds } of seed.friendships) {
      assert.deepEqual(userIds.map(String), userIds.map(String).sort());
    }
  });

  it("rejects missing references before starting the reset", async () => {
    await assert.rejects(buildSeed({ ...fixtures, users: [] }), /Unknown users fixture/);
  });

  it("rejects later-test and other databases before accessing collections", async () => {
    for (const databaseName of ["later-test", "admin", "test"]) {
      await assert.rejects(seedDatabase({ db: { databaseName } }), /Only the later database/);
    }
  });
});
