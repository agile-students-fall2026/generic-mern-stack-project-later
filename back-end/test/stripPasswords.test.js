const { expect } = require("chai");
const {
  stripPasswordsFromValue,
  stripPasswordsMiddleware,
} = require("../utils/stripPasswords");

describe("stripPasswords", function () {
  it("removes password and passwordHash from a plain object", function () {
    const result = stripPasswordsFromValue({
      id: "u_1",
      username: "siyona",
      password: "password123",
      passwordHash: "$2a$10$abcdefghijklmnopqrstuv",
    });

    expect(result).to.deep.equal({ id: "u_1", username: "siyona" });
  });

  it("removes them from nested objects and arrays", function () {
    const result = stripPasswordsFromValue({
      members: [
        { id: "u_1", passwordHash: "hash1" },
        { id: "u_2", password: "plain", profile: { passwordHash: "hash2", name: "Sam" } },
      ],
    });

    expect(result).to.deep.equal({
      members: [{ id: "u_1" }, { id: "u_2", profile: { name: "Sam" } }],
    });
  });

  it("leaves other values alone", function () {
    const createdAt = "2026-01-01";
    expect(stripPasswordsFromValue(null)).to.equal(null);
    expect(stripPasswordsFromValue("text")).to.equal("text");
    expect(stripPasswordsFromValue(5)).to.equal(5);
    expect(stripPasswordsFromValue({ createdAt, tags: ["a"] })).to.deep.equal({
      createdAt,
      tags: ["a"],
    });
  });

  it("cleans objects that have a toJSON method", function () {
    const doc = {
      toJSON() {
        return { id: "u_1", passwordHash: "hash" };
      },
    };

    expect(stripPasswordsFromValue(doc)).to.deep.equal({ id: "u_1" });
  });

  it("cleans every res.json response through the middleware", function () {
    let sent;
    const res = { json: (body) => { sent = body; return res; } };
    let called = false;

    stripPasswordsMiddleware({}, res, () => { called = true; });
    res.json({ id: "u_1", passwordHash: "hash", password: "plain" });

    expect(called).to.equal(true);
    expect(sent).to.deep.equal({ id: "u_1" });
  });
});