require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../models/User");

const valid = (overrides = {}) => ({
  name: "Test User",
  username: "TestUser",
  email: "Test@Example.com",
  password: "password123",
  ...overrides,
});

describe("User model (no database needed)", () => {
  it("trims and lowercases username and email", () => {
    const user = new User(valid({ username: "  MixedCase ", email: " A@B.COM " }));
    assert.equal(user.username, "mixedcase");
    assert.equal(user.email, "a@b.com");
  });

  it("hashes the password with bcrypt", async () => {
    const user = new User(valid());
    await user.validate();
    assert.notEqual(user.passwordHash, "password123");
    assert.match(user.passwordHash, /^\$2[aby]\$/);
    assert.equal(await user.checkPassword("password123"), true);
    assert.equal(await user.checkPassword("wrong"), false);
  });

  it("never puts the hash or password in JSON output", async () => {
    const user = new User(valid());
    await user.validate();
    const json = user.toJSON();
    assert.equal("passwordHash" in json, false);
    assert.equal("password" in json, false);
    assert.equal("_id" in json, false);
    assert.equal(typeof json.id, "string");
    assert.equal(JSON.stringify(user).includes(user.passwordHash), false);
  });

  it("applies the default settings", () => {
    const user = new User(valid());
    assert.equal(user.settings.discoverability, "everyone");
    assert.equal(user.settings.notifications.votes, true);
  });

  it("requires name, username, email and a password", () => {
    const error = new User({}).validateSync();
    for (const field of ["name", "username", "email", "passwordHash"]) {
      assert.ok(error.errors[field], `${field} should be required`);
    }
  });
});

const testUri = process.env.MONGODB_URI_TEST;

(testUri ? describe : describe.skip)("User model unique indexes (later-test database)", function () {
  this.timeout(20000);
  let connection;
  let Model;

  before(async () => {
    connection = mongoose.createConnection(testUri, { serverSelectionTimeoutMS: 10000 });
    await connection.asPromise();
    assert.equal(connection.db.databaseName, "later-test", "Refusing to run against any other database.");
    Model = connection.model("User", User.schema);
    await Model.deleteMany({});
    await Model.init(); // builds the unique indexes
  });

  after(async () => {
    if (!connection) return;
    if (Model) await Model.deleteMany({});
    await connection.close();
  });

  it("rejects a duplicate username, even with different casing", async () => {
    await Model.create(valid({ username: "dupe", email: "one@example.com" }));
    await assert.rejects(
      Model.create(valid({ username: "DUPE", email: "two@example.com" })),
      { code: 11000 }
    );
  });

  it("rejects a duplicate email, even with different casing", async () => {
    await Model.create(valid({ username: "first", email: "same@example.com" }));
    await assert.rejects(
      Model.create(valid({ username: "second", email: "SAME@example.com" })),
      { code: 11000 }
    );
  });

  it("does not return the hash from queries by default", async () => {
    const found = await Model.findOne({ username: "first" });
    assert.equal(found.passwordHash, undefined);
  });
});