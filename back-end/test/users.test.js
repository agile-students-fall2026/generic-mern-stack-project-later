require("dotenv").config({ quiet: true });
const { expect } = require("chai");
const { request } = require("chai-http");
const mongoose = require("mongoose");
const app = require("../app");
const User = require("../models/User");
const { authHeader } = require("./helpers/authHeader");

const testUri = process.env.MONGODB_URI_TEST;
const dbDescribe = testUri ? describe : describe.skip;

dbDescribe("PATCH /api/users/me/password (later-test database)", function () {
  this.timeout(20000);
  let safeToWipe = false;
  let user;

  function changePassword(body, headers = authHeader(user.id)) {
    return request.execute(app).patch("/api/users/me/password").set(headers).send(body);
  }

  async function storedHash() {
    return (await User.findById(user.id).select("+passwordHash")).passwordHash;
  }

  before(async function () {
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.db.databaseName !== "later-test") {
      await mongoose.disconnect();
      throw new Error("Refusing to run against any database except later-test.");
    }
    safeToWipe = true;
    await User.init();
  });

  after(async function () {
    if (safeToWipe) await User.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async function () {
    await User.deleteMany({});
    user = await User.create({
      name: "Pw Tester",
      username: "pwtester",
      email: "pw@example.com",
      password: "password123",
    });
  });

  it("changes the password when the current one is right", async function () {
    const response = await changePassword({ currentPassword: "password123", newPassword: "newpass456" });

    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({ ok: true });
    const stored = await User.findById(user.id).select("+passwordHash");
    expect(stored.passwordHash).to.not.equal("newpass456");
    expect(await stored.checkPassword("newpass456")).to.equal(true);
    expect(await stored.checkPassword("password123")).to.equal(false);
  });

  it("returns 401 when the current password is wrong", async function () {
    const before = await storedHash();
    const response = await changePassword({ currentPassword: "not-my-password", newPassword: "newpass456" });

    expect(response.status).to.equal(401);
    expect(response.body).to.deep.equal({ error: "Your current password is wrong." });
    expect(await storedHash()).to.equal(before);
  });

  it("returns 400 when the new password breaks the rules", async function () {
    const before = await storedHash();
    const tooShort = await changePassword({ currentPassword: "password123", newPassword: "abc1" });
    const noNumber = await changePassword({ currentPassword: "password123", newPassword: "abcdefghij" });
    const sameAsOld = await changePassword({ currentPassword: "password123", newPassword: "password123" });

    expect(tooShort.status).to.equal(400);
    expect(tooShort.body.error).to.equal("Use at least 8 characters.");
    expect(noNumber.status).to.equal(400);
    expect(noNumber.body.error).to.equal("Include at least one number.");
    expect(sameAsOld.status).to.equal(400);
    expect(await storedHash()).to.equal(before);
  });

  it("returns 400 when a field is missing", async function () {
    const response = await changePassword({ newPassword: "newpass456" });

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      error: "Enter your current password.",
      errors: [{ field: "currentPassword", message: "Enter your current password." }],
    });
  });

  it("returns 404 when the token's user no longer exists", async function () {
    const response = await changePassword(
      { currentPassword: "password123", newPassword: "newpass456" },
      authHeader(new mongoose.Types.ObjectId().toString())
    );
    expect(response.status).to.equal(404);
  });

  it("returns 404 for a token with a demo id like u_1", async function () {
    const response = await changePassword(
      { currentPassword: "password123", newPassword: "newpass456" },
      authHeader("u_1")
    );
    expect(response.status).to.equal(404);
  });

  it("returns 401 without a token", async function () {
    const response = await request
      .execute(app)
      .patch("/api/users/me/password")
      .send({ currentPassword: "password123", newPassword: "newpass456" });
    expect(response.status).to.equal(401);
  });
});