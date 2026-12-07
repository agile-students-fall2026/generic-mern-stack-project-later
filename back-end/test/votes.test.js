const { expect } = require("chai");
const { request } = require("chai-http");
const { Types } = require("mongoose");
const app = require("../app");
const fixtures = require("../data/demoData");
const Vote = require("../models/vote");
const { insertFixtures } = require("./support/fixtures");
const { authHeader } = require("./helpers/authHeader");

describe("Vote routes", function () {
    let seed;
    // Seeded documents are in the same order as the fixtures, so find ObjectIds by fixture id.
    const idOf = (name, fixtureId) => String(seed[name][fixtures[name].findIndex(({ id }) => id === fixtureId)]._id);
    const siyona = () => idOf("users", "u_1");

    before(async function () {
        seed = await insertFixtures();
    });
    // Restore the seeded votes so every test starts from the same tally.
    beforeEach(async function () {
        await Vote.deleteMany({});
        await Vote.insertMany(seed.votes);
    });

    function getVotes(savedPlaceId, userId = siyona()) {
        return request.execute(app).get(`/api/saved-places/${savedPlaceId}/votes`).set(authHeader(userId));
    }
    function vote(savedPlaceId, body, userId = siyona()) {
        return request.execute(app).put(`/api/saved-places/${savedPlaceId}/vote`).set(authHeader(userId)).send(body);
    }

    describe("GET /api/saved-places/:id/votes", function () {
        it("returns the tally and my vote", async function () {
            // sp_6 on the Paris list: Siyona must-go, Samantha must-go, Tiffany down.
            const response = await getVotes(idOf("savedPlaces", "sp_6"));

            expect(response.status).to.equal(200);
            expect(response.body).to.deep.equal({
                savedPlaceId: idOf("savedPlaces", "sp_6"),
                canVote: true,
                myVote: "must-go",
                counts: { "must-go": 2, down: 1, pass: 0 },
            });
        });

        it("says canVote false on a list the user isn't on", async function () {
            // sp_1 is on the New York list. Siyona isn't a member.
            const response = await getVotes(idOf("savedPlaces", "sp_1"));

            expect(response.status).to.equal(200);
            expect(response.body).to.include({ canVote: false, myVote: null });
            expect(response.body.counts["must-go"]).to.equal(4);
        });

        it("only counts votes from list members", async function () {
            // Arjun isn't on the Paris list.
            await Vote.create({ savedPlaceId: idOf("savedPlaces", "sp_6"), userId: idOf("users", "u_5"), value: "pass" });
            const response = await getVotes(idOf("savedPlaces", "sp_6"));

            expect(response.body.counts).to.deep.equal({ "must-go": 2, down: 1, pass: 0 });
        });

        it("returns 404 for an unknown saved place and 400 for a bad id", async function () {
            const missing = await getVotes(new Types.ObjectId().toHexString());
            const bad = await getVotes("sp_6");

            expect(missing.status).to.equal(404);
            expect(bad.status).to.equal(400);
        });
    });

    describe("PUT /api/saved-places/:id/vote", function () {
        it("adds a first vote", async function () {
            // sp_7: only Tiffany voted (down).
            const before = await Vote.countDocuments();
            const response = await vote(idOf("savedPlaces", "sp_7"), { value: "must-go" });

            expect(response.status).to.equal(200);
            expect(response.body).to.deep.equal({
                ok: true,
                savedPlaceId: idOf("savedPlaces", "sp_7"),
                canVote: true,
                myVote: "must-go",
                counts: { "must-go": 1, down: 1, pass: 0 },
            });
            expect(await Vote.countDocuments()).to.equal(before + 1);
        });

        it("replaces an existing vote instead of adding a second one", async function () {
            const savedPlaceId = idOf("savedPlaces", "sp_6");
            const before = await Vote.countDocuments();
            const response = await vote(savedPlaceId, { value: "pass" });

            expect(response.status).to.equal(200);
            expect(response.body.myVote).to.equal("pass");
            expect(response.body.counts).to.deep.equal({ "must-go": 1, down: 1, pass: 1 });
            expect(await Vote.countDocuments()).to.equal(before);
            const mine = await Vote.find({ savedPlaceId, userId: siyona() }).lean();
            expect(mine.map(({ value }) => value)).to.deep.equal(["pass"]);
        });

        it("returns 400 when the value isn't a vote option or the id is bad", async function () {
            const savedPlaceId = idOf("savedPlaces", "sp_6");
            const bad = await vote(savedPlaceId, { value: "maybe" });
            const missing = await vote(savedPlaceId, {});
            const badId = await vote("sp_6", { value: "down" });

            expect([bad.status, missing.status, badId.status]).to.deep.equal([400, 400, 400]);
            expect(bad.body.error).to.be.a("string");
            expect(await Vote.findOne({ savedPlaceId, userId: siyona() }).lean()).to.include({ value: "must-go" });
        });

        it("returns 404 for an unknown saved place", async function () {
            const response = await vote(new Types.ObjectId().toHexString(), { value: "down" });
            expect(response.status).to.equal(404);
        });

        it("returns 403 when the user isn't on the list", async function () {
            const response = await vote(idOf("savedPlaces", "sp_1"), { value: "down" });
            expect(response.status).to.equal(403);
        });
    });
});