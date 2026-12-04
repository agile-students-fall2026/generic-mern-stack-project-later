const assert = require("node:assert/strict");
const { mock } = require("node:test");
const mongoose = require("mongoose");
const { connectDatabase } = require("../db/connection");

describe("Database connection", () => {
  afterEach(() => mock.restoreAll());

  it("rejects missing configuration before calling the driver", async () => {
    const connect = mock.method(mongoose, "connect", async () => {});
    await assert.rejects(connectDatabase(" "), /MONGODB_URI is missing/);
    assert.equal(connect.mock.callCount(), 0);
  });

  it("waits for the configured database before continuing", async () => {
    const uri = "mongodb://example.invalid/later";
    const connect = mock.method(mongoose, "connect", async () => {});
    await connectDatabase(uri);
    assert.deepEqual(connect.mock.calls[0].arguments, [uri, { serverSelectionTimeoutMS: 10000 }]);
  });

  it("keeps driver details out of startup errors", async () => {
    mock.method(mongoose, "connect", async () => { throw new Error("private driver detail"); });
    await assert.rejects(connectDatabase("invalid"), (error) =>
      error.message.includes("Atlas network access") && !error.message.includes("private driver detail"));
  });
});
