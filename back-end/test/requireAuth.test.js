const { expect } = require("chai");
const { request } = require("chai-http");
const jwt = require("jsonwebtoken");
const app = require("../app");
const requireAuth = require("../middleware/requireAuth");
const { authHeader } = require("./helpers/authHeader");

const protectedRoutes = [
  ["get", "/api/users/me"],
  ["get", "/api/users/search"],
  ["get", "/api/saved-places/sp_1/votes"],
  ["put", "/api/saved-places/sp_1/vote"],
  ["patch", "/api/users/me/password"],
];

function call(method, path, headers = {}) {
  return request.execute(app)[method](path).set(headers).send(method === "get" ? undefined : {});
}

describe("requireAuth middleware", function () {
  describe("protected routes return 401", function () {
    for (const [method, path] of protectedRoutes) {
      it(`${method.toUpperCase()} ${path} without a token`, async function () {
        const response = await call(method, path);
        expect(response.status).to.equal(401);
        expect(response.body).to.deep.equal({ error: "Log in to continue." });
      });
    }

    it("with a malformed Authorization header", async function () {
      for (const value of ["Bearer", "Token abc", "abc", "Bearer a b"]) {
        const response = await call("get", "/api/users/me", { Authorization: value });
        expect(response.status, value).to.equal(401);
      }
    });

    it("with a token that isn't a JWT", async function () {
      const response = await call("get", "/api/users/me", { Authorization: "Bearer not-a-token" });
      expect(response.status).to.equal(401);
    });

    it("with a token signed by a different secret", async function () {
      const forged = jwt.sign({ id: "u_1" }, "some-other-secret");
      const response = await call("get", "/api/users/me", { Authorization: `Bearer ${forged}` });
      expect(response.status).to.equal(401);
    });

    it("with an expired token", async function () {
      const expired = jwt.sign({ id: "u_1" }, process.env.JWT_SECRET, { expiresIn: -10 });
      const response = await call("get", "/api/users/me", { Authorization: `Bearer ${expired}` });
      expect(response.status).to.equal(401);
    });

    it("with a valid token that has no id", async function () {
      const noId = jwt.sign({ hello: "world" }, process.env.JWT_SECRET);
      const response = await call("get", "/api/users/me", { Authorization: `Bearer ${noId}` });
      expect(response.status).to.equal(401);
    });
  });

  describe("valid token", function () {
    it("lets the request through", async function () {
      // "u_1" is not a real database id, so the profile is 404. What matters is that it is not 401.
      const response = await call("get", "/api/users/me", authHeader());
      expect(response.status).to.not.equal(401);
    });

    it("sets req.user.id from the token", function () {
      const headers = authHeader("u_42");
      const req = { method: "GET", path: "/users/me", get: (name) => headers[name] };
      let nextCalled = false;

      requireAuth(req, {}, () => { nextCalled = true; });

      expect(nextCalled).to.equal(true);
      expect(req.user).to.deep.equal({ id: "u_42" });
    });
  });

  describe("public routes stay open without a token", function () {
    it("GET /api/config", async function () {
      const response = await call("get", "/api/config");
      expect(response.status).to.equal(200);
    });

    it("POST /api/auth/login reaches validation (400, not 401)", async function () {
      const response = await call("post", "/api/auth/login");
      expect(response.status).to.equal(400);
    });

    it("POST /api/auth/signup reaches validation (400, not 401)", async function () {
      const response = await call("post", "/api/auth/signup");
      expect(response.status).to.equal(400);
    });

    it("GET /api/users/username-available reaches validation (400, not 401)", async function () {
      const response = await call("get", "/api/users/username-available");
      expect(response.status).to.equal(400);
    });

    it("logout, forgot-password and reset-password", async function () {
      expect((await call("post", "/api/auth/logout")).status).to.equal(200);
      expect((await call("post", "/api/auth/forgot-password")).status).to.equal(400);
      expect((await call("post", "/api/auth/reset-password")).status).to.equal(400);
    });
  });
});