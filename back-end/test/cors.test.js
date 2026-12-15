const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");

describe("CORS", function () {
  let originalOrigins;

  beforeEach(function () {
    originalOrigins = process.env.CORS_ORIGINS;
  });

  afterEach(function () {
    if (originalOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = originalOrigins;
  });

  async function get(origin) {
    const req = request.execute(app).get("/");
    if (origin) req.set("Origin", origin);
    return req;
  }

  it("allows an origin on the list and reflects it", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await get("http://allowed.example");

    expect(response.status).to.equal(200);
    expect(response.headers["access-control-allow-origin"]).to.equal("http://allowed.example");
    expect(response.body.message).to.equal("Back-end is running.");
  });

  it("allows every origin in a comma-separated list", async function () {
    process.env.CORS_ORIGINS = "http://one.example, http://two.example";
    const response = await get("http://two.example");

    expect(response.status).to.equal(200);
    expect(response.headers["access-control-allow-origin"]).to.equal("http://two.example");
  });

  it("refuses an origin that is not on the list", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await get("http://blocked.example");

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({ error: "Origin not allowed." });
    expect(response.headers["access-control-allow-origin"]).to.equal(undefined);
  });

  it("refuses a lookalike origin", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await get("http://allowed.example.evil");

    expect(response.status).to.equal(403);
    expect(response.body.error).to.equal("Origin not allowed.");
  });

  it("refuses a preflight from an origin that is not on the list", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await request.execute(app)
      .options("/api/config")
      .set("Origin", "http://blocked.example")
      .set("Access-Control-Request-Method", "POST");

    expect(response.status).to.equal(403);
    expect(response.headers["access-control-allow-origin"]).to.equal(undefined);
  });

  it("allows a preflight from a listed origin", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await request.execute(app)
      .options("/api/config")
      .set("Origin", "http://allowed.example")
      .set("Access-Control-Request-Method", "POST");

    expect(response.status).to.equal(204);
    expect(response.headers["access-control-allow-origin"]).to.equal("http://allowed.example");
  });

  it("allows requests that do not send an Origin", async function () {
    process.env.CORS_ORIGINS = "http://allowed.example";
    const response = await get();

    expect(response.status).to.equal(200);
    expect(response.body.message).to.equal("Back-end is running.");
  });
});
