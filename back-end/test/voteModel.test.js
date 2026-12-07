const assert = require("node:assert/strict");
const { Types } = require("mongoose");
const Vote = require("../models/vote");
const { VOTE_OPTIONS } = require("../data/demoData");

describe("Vote model", () => {
    const savedPlaceId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    before(() => Vote.createIndexes());

    it("accepts every shared vote option and nothing else", async () => {
        for (const { value } of VOTE_OPTIONS) {
            await new Vote({ savedPlaceId, userId, value }).validate();
        }
        for (const value of ["maybe", "", undefined]) {
            await assert.rejects(new Vote({ savedPlaceId, userId, value }).validate());
        }
    });

    it("allows one vote per user per saved place", async () => {
        await Vote.create({ savedPlaceId, userId, value: "down" });
        await assert.rejects(Vote.create({ savedPlaceId, userId, value: "pass" }), { code: 11000 });
        await Vote.create({ savedPlaceId, userId: new Types.ObjectId(), value: "pass" });
        await Vote.create({ savedPlaceId: new Types.ObjectId(), userId, value: "pass" });
    });

    it("serializes a string id", () => {
        const json = new Vote({ savedPlaceId, userId, value: "down" }).toJSON();
        assert.equal(typeof json.id, "string");
        assert.ok(!Object.hasOwn(json, "_id"));
    });
});