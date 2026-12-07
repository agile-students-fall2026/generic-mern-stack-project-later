const mongoose = require("mongoose");
const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const List = require("../models/list");
const SavedPlace = require("../models/savedPlace");
const demoData = require("../data/demoData");
const { insertFixtures } = require("./support/fixtures");
const { authHeader } = require("./helpers/authHeader");

const get = (path, userId) => request.execute(app).get(path).set(authHeader(userId));

describe("Friend routes", () => {
    let seed;
    // The seed gives every fixture a fresh ObjectId, so look each one up by its fixture id
    const idOf = (collection, fixtureId) =>
        String(seed[collection][demoData[collection].findIndex(({ id }) => id === fixtureId)]._id);
    let siyona; // u_1

    before(async function () {
        this.timeout(30000);
        seed = await insertFixtures();
        siyona = idOf("users", "u_1");
    });

    it("lists friends sorted by name with shared cities", async () => {
        const res = await get("/api/friends", siyona);
        expect(res.status).to.equal(200);
        expect(res.body.map(({ username }) => username)).to.deep.equal(["arjunsh", "samantha", "tiffy"]);
        expect(res.body.map(({ sharedCities }) => sharedCities)).to.deep.equal([[], ["Paris"], ["Paris"]]);
        expect(res.body[0]).to.not.have.property("password");
    });

    it("filters by username, ignoring case and a leading @", async () => {
        const res = await get("/api/friends?q=@TIF", siyona);
        expect(res.body.map(({ username }) => username)).to.deep.equal(["tiffy"]);
        const none = await get("/api/friends?q=zzz", siyona);
        expect(none.status).to.equal(200);
        expect(none.body).to.deep.equal([]);
    });

    describe("GET /api/friends/most-saved", () => {
        it("returns friends' saves for the signed-in user, not as a friend id", async () => {
            const res = await get("/api/friends/most-saved", siyona);
            expect(res.status).to.equal(200);
            expect(res.body.map(({ id }) => id)).to.deep.equal([idOf("places", "p_6"), idOf("places", "p_7")]);
            expect(res.body[0]).to.include({
                name: "Sacré-Cœur",
                cityName: "Paris",
                categoryLabel: "Viewpoint",
                saveCount: 1,
                savedByLabel: "Saved by Samantha",
            });
        });

        it("leaves out places friends saved on lists the user has not joined", async () => {
            // Samantha, Tiffany and Arjun saved p_2, p_3 and p_4 on the New York list. Siyona is not on it.
            const res = await get("/api/friends/most-saved", siyona);
            const ids = res.body.map(({ id }) => id);
            for (const placeId of ["p_2", "p_3", "p_4"]) expect(ids).not.to.include(idOf("places", placeId));
            for (const place of res.body) expect(place.cityName).to.equal("Paris");
        });

        it("counts every friend who saved the place, across the user's lists", async () => {
            // A second Paris list where Tiffany saves Sacré-Cœur too. Removed after, so later tests see the fixtures.
            const list = await List.create({
                cityId: idOf("cities", "c_paris"),
                ownerId: siyona,
                memberIds: [siyona, idOf("users", "u_4")],
                inviteCode: "PAR-TWO2",
            });
            const saved = await SavedPlace.create({
                listId: list._id,
                placeId: idOf("places", "p_6"),
                savedBy: idOf("users", "u_4"),
            });
            try {
                const res = await get("/api/friends/most-saved", siyona);
                expect(res.status).to.equal(200);
                expect(res.body[0]).to.include({
                    id: idOf("places", "p_6"),
                    saveCount: 2,
                    savedByLabel: "Saved by Samantha and Tiffany",
                });
            } finally {
                await SavedPlace.deleteOne({ _id: saved._id });
                await List.deleteOne({ _id: list._id });
            }
        });
    });

    describe("GET /api/friends/:id", () => {
        it("returns a friend's profile with only shared-list saves", async () => {
            const samantha = idOf("users", "u_2");
            const res = await get(`/api/friends/${samantha}`, siyona);
            expect(res.status).to.equal(200);
            expect(res.body.friend).to.deep.include({ id: samantha, username: "samantha" });
            expect(new Date(res.body.friendsSince).toISOString().slice(0, 10)).to.equal("2025-03-01");
            expect(res.body.stats).to.deep.equal({
                placesSaved: demoData.savedPlaces.filter(({ savedBy }) => savedBy === "u_2").length,
                listsShared: 1,
                placesVisited: demoData.visits.filter(({ userId }) => userId === "u_2").length,
            });
            expect(res.body.sharedCities).to.deep.equal([{ id: idOf("cities", "c_paris"), name: "Paris" }]);
            expect(res.body.recentlySaved.map(({ savedPlaceId }) => savedPlaceId))
                .to.deep.equal(["sp_6", "sp_7"].map((id) => idOf("savedPlaces", id)));
            expect(res.body.invitableLists).to.deep.equal([]);
        });

        it("offers the user's lists the friend is not on", async () => {
            const res = await get(`/api/friends/${idOf("users", "u_5")}`, siyona);
            expect(res.status).to.equal(200);
            expect(res.body.recentlySaved).to.deep.equal([]);
            expect(res.body.invitableLists).to.have.length(1);
            expect(res.body.invitableLists[0]).to.include({
                listId: idOf("lists", "l_2"),
                cityId: idOf("cities", "c_paris"),
                cityName: "Paris",
            });
        });

        it("returns 404 for a non-friend, yourself, or a missing user", async () => {
            for (const id of [idOf("users", "u_3"), siyona, String(new mongoose.Types.ObjectId()), "nope"]) {
                const res = await get(`/api/friends/${id}`, siyona);
                expect(res.status).to.equal(404);
                expect(res.body).to.deep.equal({ error: "Friend not found" });
            }
        });
    });

    it("gives a brand-new account an empty Home instead of an error", async () => {
        const signup = await request.execute(app).post("/api/auth/signup").send({
            username: "fresh_account",
            email: "fresh@example.com",
            password: "testpass123",
        });
        expect(signup.status).to.equal(201);
        const fresh = signup.body.user.id;

        for (const path of ["/api/lists", "/api/friends", "/api/friends/most-saved"]) {
            const res = await get(path, fresh);
            expect(res.status, path).to.equal(200);
            expect(res.body, path).to.deep.equal([]);
        }
    });
});