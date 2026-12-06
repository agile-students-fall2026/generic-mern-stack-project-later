const assert = require("node:assert/strict");
const { checkTestUri, testDb } = require("./support/databaseHooks");
const { insertFixtures } = require("./support/fixtures");

describe("Test database", () => {
  it("rejects missing configuration and URIs pointing outside later-test", () => {
    for (const uri of [undefined, "invalid", "mongodb://localhost/", "mongodb://localhost/later"]) {
      assert.throws(() => checkTestUri(uri), /MONGODB_URI_TEST/);
    }
  });

  it("inserts linked fixtures and rolls back the entire batch on a duplicate", async function () {
    this.timeout(30000);
    await testDb().collection("cities").createIndex({ name: 1, country: 1 }, { unique: true });
    const { lists } = await insertFixtures();
    const stored = await testDb().collection("lists").findOne({ _id: lists[0]._id });
    assert.ok(await testDb().collection("cities").findOne({ _id: stored.cityId }));
    assert.ok(await testDb().collection("users").findOne({ _id: stored.ownerId }));
    const originalCount = await testDb().collection("users").countDocuments();
    await assert.rejects(insertFixtures(), { code: 11000 });
    assert.equal(await testDb().collection("users").countDocuments(), originalCount);
  });
});

describe("Test database suite isolation", () => {
  it("starts without fixtures left by a preceding suite", async () => {
    assert.equal(await testDb().collection("lists").countDocuments(), 0);
  });
});
