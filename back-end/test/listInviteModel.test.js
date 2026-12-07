const assert = require("node:assert/strict");
const { Types } = require("mongoose");
const ListInvite = require("../models/listInvite");

describe("ListInvite model", () => {
  const listId = new Types.ObjectId();
  const fromUserId = new Types.ObjectId();
  const toUserId = new Types.ObjectId();

  it("starts as pending and uses string ids in JSON", async () => {
    const invite = new ListInvite({ listId, fromUserId, toUserId });
    await invite.validate();
    assert.equal(invite.status, "pending");
    const json = JSON.parse(JSON.stringify(invite));
    assert.equal(json.id, invite._id.toHexString());
    assert.equal(json.listId, listId.toHexString());
    assert.ok(!Object.hasOwn(json, "_id"));
  });

  it("requires a list, a sender and a receiver", async () => {
    for (const missing of ["listId", "fromUserId", "toUserId"]) {
      const fields = { listId, fromUserId, toUserId };
      delete fields[missing];
      await assert.rejects(new ListInvite(fields).validate(), new RegExp(missing));
    }
  });

  it("only accepts the three statuses", async () => {
    for (const status of ["pending", "accepted", "declined"]) {
      await new ListInvite({ listId, fromUserId, toUserId, status }).validate();
    }
    await assert.rejects(new ListInvite({ listId, fromUserId, toUserId, status: "maybe" }).validate(), /status/);
  });

  it("does not let someone invite themselves", async () => {
    await assert.rejects(
      new ListInvite({ listId, fromUserId, toUserId: fromUserId }).validate(),
      /invite yourself/
    );
  });

  it("only allows one pending invite per person per list", () => {
    const unique = ListInvite.schema.indexes().find(([keys, options]) =>
      keys.listId === 1 && keys.toUserId === 1 && options.unique);
    assert.ok(unique);
    assert.deepEqual(unique[1].partialFilterExpression, { status: "pending" });
  });
});
