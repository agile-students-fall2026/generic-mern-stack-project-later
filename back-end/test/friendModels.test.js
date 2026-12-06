const assert = require("node:assert/strict");
const { Types } = require("mongoose");
const Friendship = require("../models/friendship");
const FriendRequest = require("../models/friendRequest");

describe("Friendship model", () => {
    const [a, b, c] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    before(() => Friendship.createIndexes());

    it("stores the pair sorted and serializes string ids", async () => {
        const friendship = new Friendship({ userIds: [b, a] });
        await friendship.validate();
        const expected = [a, b].map(String).sort();
        assert.deepEqual(Array.from(friendship.userIds, String), expected);
        const json = JSON.parse(JSON.stringify(friendship));
        assert.equal(json.id, friendship._id.toHexString());
        assert.deepEqual(json.userIds, expected);
        assert.ok(!Object.hasOwn(json, "_id"));
    });

    it("rejects a pair that isn't two different users", async () => {
        for (const userIds of [[a], [a, a], [a, b, c]]) {
            await assert.rejects(new Friendship({ userIds }).validate(), /two different users/);
        }
    });

    it("rejects the same pair in either order but lets a user have several friends", async () => {
        await Friendship.create({ userIds: [a, b] });
        await assert.rejects(Friendship.create({ userIds: [b, a] }), { code: 11000 });
        await Friendship.create({ userIds: [a, c] });
    });
});

describe("FriendRequest model", () => {
    const from = new Types.ObjectId();
    const to = new Types.ObjectId();
    before(() => FriendRequest.createIndexes());

    it("defaults to pending", async () => {
        const request = new FriendRequest({ fromUserId: from, toUserId: to });
        await request.validate();
        assert.equal(request.status, FriendRequest.REQUEST_STATUS[0]);
    });

    it("rejects an unknown status and a request to yourself", async () => {
        await assert.rejects(new FriendRequest({ fromUserId: from, toUserId: to, status: "maybe" }).validate());
        await assert.rejects(new FriendRequest({ fromUserId: from, toUserId: from }).validate(), /can't add yourself/);
    });

    it("allows one pending request per direction", async () => {
        const first = await FriendRequest.create({ fromUserId: from, toUserId: to });
        await assert.rejects(FriendRequest.create({ fromUserId: from, toUserId: to }), { code: 11000 });
        await FriendRequest.create({ fromUserId: to, toUserId: from });
        first.status = "declined";
        await first.save();
        await FriendRequest.create({ fromUserId: from, toUserId: to });
    });
});