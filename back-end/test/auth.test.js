require("dotenv").config({ quiet: true });
const { expect } = require("chai");
const { request } = require("chai-http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../app");
const User = require("../models/User");
const { users } = require("../data/demoData");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const testUri = process.env.MONGODB_URI_TEST;
const dbDescribe = testUri ? describe : describe.skip;

function post(path, body) {
  return request.execute(app).post(path).send(body);
}

dbDescribe("auth routes with the User model (later-test database)", function () {
  this.timeout(20000);
  let safeToWipe = false;
  let originalExpiresIn;

  before(async function () {
    originalExpiresIn = process.env.JWT_EXPIRES_IN;
    process.env.JWT_EXPIRES_IN = "1h";

    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.db.databaseName !== "later-test") {
      await mongoose.disconnect();
      throw new Error("Refusing to run against any database except later-test.");
    }
    safeToWipe = true;
    await User.init(); // builds the unique indexes
  });

  after(async function () {
    if (originalExpiresIn === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = originalExpiresIn;

    if (safeToWipe) await User.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async function () {
    await User.deleteMany({});
    await User.create({
      name: "Siyona Goel",
      username: "siyona",
      email: "siyona@example.com",
      password: "password123",
    });
  });

  describe("POST /api/auth/signup", function () {
    it("creates a user, returns a token, and never returns the hash", async function () {
      const response = await post("/api/auth/signup", {
        username: "Test_Person",
        email: "Test.Person@example.com",
        password: "testpass123",
      });

      expect(response.status).to.equal(201);
      const { token, user } = response.body;
      expect(user.username).to.equal("test_person");
      expect(user.name).to.equal("test_person");
      expect(user.email).to.equal("test.person@example.com");
      expect(user).to.not.have.property("password");
      expect(user).to.not.have.property("passwordHash");

      const payload = jwt.verify(token, process.env.JWT_SECRET);
      expect(payload.id).to.equal(user.id);

      const stored = await User.findOne({ username: "test_person" }).select("+passwordHash");
      expect(stored.passwordHash).to.not.equal("testpass123");
      expect(await stored.checkPassword("testpass123")).to.equal(true);
      expect(await User.countDocuments()).to.equal(2);
    });

    it("returns 400 when a field is missing", async function () {
      const noUsername = await post("/api/auth/signup", { email: "a@example.com", password: "testpass123" });
      const noEmail = await post("/api/auth/signup", { username: "newbie", password: "testpass123" });
      const noPassword = await post("/api/auth/signup", { username: "newbie", email: "a@example.com" });

      expect(noUsername.status).to.equal(400);
      expect(noEmail.status).to.equal(400);
      expect(noPassword.status).to.equal(400);
      expect(await User.countDocuments()).to.equal(1);
    });

    it("returns 400 when the username breaks the rules", async function () {
      const tooShort = await post("/api/auth/signup", {
        username: "ab",
        email: "a@example.com",
        password: "testpass123",
      });
      const badChars = await post("/api/auth/signup", {
        username: "no spaces!",
        email: "a@example.com",
        password: "testpass123",
      });

      expect(tooShort.status).to.equal(400);
      expect(tooShort.body.error).to.equal("Use at least 3 characters.");
      expect(badChars.status).to.equal(400);
      expect(badChars.body.error).to.equal("Use only letters, numbers, and underscores.");
    });

    it("returns 400 when the email is invalid", async function () {
      const response = await post("/api/auth/signup", {
        username: "newbie",
        email: "not-an-email",
        password: "testpass123",
      });

      expect(response.status).to.equal(400);
      expect(response.body.error).to.equal("Enter a valid email address.");
    });

    it("returns 400 when the email is already used, ignoring case", async function () {
      const response = await post("/api/auth/signup", {
        username: "copycat",
        email: "SIYONA@example.com",
        password: "testpass123",
      });

      expect(response.status).to.equal(400);
      expect(response.body).to.deep.equal({ error: "That email is already in use." });
      expect(await User.countDocuments()).to.equal(1);
    });

    it("returns 409 when the username is taken, ignoring case", async function () {
      const response = await post("/api/auth/signup", {
        username: "Siyona",
        email: "other@example.com",
        password: "testpass123",
      });

      expect(response.status).to.equal(409);
      expect(response.body).to.deep.equal({ error: "That username is taken." });
      expect(await User.countDocuments()).to.equal(1);
    });

    it("returns 400 when the password breaks the rules", async function () {
      const response = await post("/api/auth/signup", {
        username: "weakling",
        email: "weak@example.com",
        password: "abc",
      });

      expect(response.status).to.equal(400);
      expect(response.body.error).to.equal("Use at least 8 characters.");
    });
  });

  describe("POST /api/auth/login", function () {
    it("returns a token and the user when email and password match", async function () {
      const response = await post("/api/auth/login", {
        email: "siyona@example.com",
        password: "password123",
      });

      expect(response.status).to.equal(200);
      const { token, user } = response.body;
      expect(user.username).to.equal("siyona");
      expect(user).to.not.have.property("password");
      expect(user).to.not.have.property("passwordHash");

      const payload = jwt.verify(token, process.env.JWT_SECRET);
      expect(payload.id).to.equal(user.id);
      expect(payload.exp - payload.iat).to.equal(3600); // JWT_EXPIRES_IN=1h in this test
    });

    it("also accepts a username in the same box, ignoring case", async function () {
      const response = await post("/api/auth/login", {
        email: "Siyona",
        password: "password123",
      });

      expect(response.status).to.equal(200);
      expect(response.body.user.username).to.equal("siyona");
    });

    it("returns 401 and no token when the password is wrong", async function () {
      const response = await post("/api/auth/login", {
        email: "siyona@example.com",
        password: "wrong-password",
      });

      expect(response.status).to.equal(401);
      expect(response.body).to.deep.equal({ error: "Wrong email or password." });
    });

    it("returns 401 when the account doesn't exist", async function () {
      const response = await post("/api/auth/login", {
        email: "nobody@example.com",
        password: "password123",
      });

      expect(response.status).to.equal(401);
    });

    it("returns 400 when a field is missing", async function () {
      const response = await post("/api/auth/login", { email: "siyona@example.com" });

      expect(response.status).to.equal(400);
      expect(response.body).to.deep.equal({
        error: "Enter your password.",
        errors: [{ field: "password", message: "Enter your password." }],
      });
    });
  });

  describe("GET /api/users/username-available", function () {
    function check(username) {
      return request.execute(app).get("/api/users/username-available").query({ username });
    }

    it("says a free username is available", async function () {
      const response = await check("brand_new_name");

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({ available: true });
    });

    it("says a taken username is not available (ignoring case)", async function () {
      const response = await check("SIYONA");

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({ available: false });
    });

    it("returns 400 when the username is missing or invalid", async function () {
      const missing = await request.execute(app).get("/api/users/username-available");
      const invalid = await check("no spaces!");

      expect(missing.status).to.equal(400);
      expect(invalid.status).to.equal(400);
      expect(invalid.body).to.deep.equal({
        error: "Use only letters, numbers, and underscores.",
        errors: [{ field: "username", message: "Use only letters, numbers, and underscores." }],
      });
    });
  });
});

// These routes don't touch the database yet, so they always run.
describe("other auth routes (no database)", function () {
  const me = users.find((user) => user.id === "u_1");
  const originalPassword = me.password;

  afterEach(function () {
    me.password = originalPassword;
  });

  describe("POST /api/auth/logout", function () {
    it("returns { ok: true }", async function () {
      const response = await post("/api/auth/logout", {});

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({ ok: true });
    });
  });

  describe("POST /api/auth/forgot-password", function () {
    it("returns { ok: true } for any valid email", async function () {
      const known = await post("/api/auth/forgot-password", { email: "siyona@example.com" });
      const unknown = await post("/api/auth/forgot-password", { email: "nobody@example.com" });

      expect(known.status).to.equal(200);
      expect(known.body).to.deep.equal({ ok: true });
      expect(unknown.body).to.deep.equal({ ok: true });
    });

    it("returns 400 when the email is missing or invalid", async function () {
      const missing = await post("/api/auth/forgot-password", {});
      const invalid = await post("/api/auth/forgot-password", { email: "abc" });

      expect(missing.status).to.equal(400);
      expect(invalid.status).to.equal(400);
      expect(invalid.body).to.deep.equal({
        error: "Enter a valid email address.",
        errors: [{ field: "email", message: "Enter a valid email address." }],
      });
    });
  });

  describe("POST /api/auth/reset-password", function () {
    it("sets the new password without needing the current one", async function () {
      const response = await post("/api/auth/reset-password", { newPassword: "newpass456" });

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({ ok: true });
      expect(me.password).to.equal("newpass456");
    });

    it("returns 400 when the new password is too short", async function () {
      const response = await post("/api/auth/reset-password", { newPassword: "abc1" });

      expect(response.status).to.equal(400);
      expect(response.body).to.deep.equal({ error: "Use at least 8 characters." });
      expect(me.password).to.equal(originalPassword);
    });

    it("returns 400 when the new password has no number", async function () {
      const response = await post("/api/auth/reset-password", { newPassword: "abcdefghij" });

      expect(response.status).to.equal(400);
      expect(response.body).to.deep.equal({ error: "Include at least one number." });
    });

    it("returns 400 when the new password is missing", async function () {
      const response = await post("/api/auth/reset-password", {});

      expect(response.status).to.equal(400);
      expect(response.body).to.deep.equal({
        error: "Enter a new password.",
        errors: [{ field: "newPassword", message: "Enter a new password." }],
      });
    });

    it("returns 400 when it's the same as the old password", async function () {
      const response = await post("/api/auth/reset-password", { newPassword: "password123" });

      expect(response.status).to.equal(400);
      expect(me.password).to.equal(originalPassword);
    });
  });
});