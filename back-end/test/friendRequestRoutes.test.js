const { expect } = require("chai");
const { request } = require("chai-http");
const { Types } = require("mongoose");
const app = require("../app");
const Friendship = require("../models/friendship");
const FriendRequest = require("../models/friendRequest");
const User = require("../models/User");
const { REQUEST_DIRECTION } = require("../logic/friendRequest");

let count = 0;

// A real signup, so these are fresh accounts with ObjectIds and real tokens.
async function signUp(name) {
    const username = `${name}${++count}`;
    const res = await request.execute(app).post("/api/auth/signup")
        .send({ username, name, email: `${username}@example.com`, password: "password123" });
    expect(res.status).to.equal(201);
    const auth = (req) => req.set("Authorization", `Bearer ${res.body.token}`);
    return {
        id: res.body.user.id,
        username,
        get: (path) => auth(request.execute(app).get(`/api${path}`)),
        post: (path, body) => auth(request.execute(app).post(`/api${path}`)).send(body),
    };
}

describe("Friend request routes", function () {
    this.timeout(30000);
    before(() => Promise.all([Friendship.createIndexes(), FriendRequest.createIndexes()]));

    it("lets two new accounts become friends end to end", async () => {
        const ana = await signUp("ana");
        const ben = await signUp("ben");

        const found = await ben.get(`/users/search?q=@${ana.username}`);
        expect(found.body.map(({ id }) => id)).to.deep.equal([ana.id]);
        expect(found.body[0].pendingRequest).to.equal(null);

        const sent = await ben.post("/friends/requests", { toUserId: ana.id });
        expect(sent.status).to.equal(201);

        const searchAgain = await ben.get(`/users/search?q=${ana.username}`);
        expect(searchAgain.body[0].pendingRequest).to.deep.equal({ id: sent.body.id, direction: REQUEST_DIRECTION.SENT });
        const theirSide = await ana.get(`/users/search?q=${ben.username}`);
        expect(theirSide.body[0].pendingRequest).to.deep.equal({ id: sent.body.id, direction: REQUEST_DIRECTION.RECEIVED });

        const inbox = await ana.get("/friends/requests");
        expect(inbox.body.map(({ id, from }) => [id, from.id])).to.deep.equal([[sent.body.id, ben.id]]);

        const accepted = await ana.post(`/friends/requests/${sent.body.id}/respond`, { response: "accept" });
        expect(accepted.status).to.equal(200);

        for (const [me, other] of [[ana, ben], [ben, ana]]) {
            const friends = await me.get("/friends");
            expect(friends.body.map(({ id }) => id)).to.deep.equal([other.id]);
            expect(friends.body[0].sharedCities).to.deep.equal([]);
        }
        expect((await ana.get("/friends/requests")).body).to.deep.equal([]);
        expect((await ben.get(`/users/search?q=${ana.username}`)).body).to.deep.equal([]);
    });

    it("rejects adding yourself, duplicates in either direction, and existing friends", async () => {
        const cara = await signUp("cara");
        const dev = await signUp("dev");

        const self = await cara.post("/friends/requests", { toUserId: cara.id });
        expect(self.status).to.equal(400);

        const first = await cara.post("/friends/requests", { toUserId: dev.id });
        expect(first.status).to.equal(201);
        const duplicate = await cara.post("/friends/requests", { toUserId: dev.id });
        expect(duplicate.status).to.equal(409);
        const reverse = await dev.post("/friends/requests", { toUserId: cara.id });
        expect(reverse.status).to.equal(409);

        await dev.post(`/friends/requests/${first.body.id}/respond`, { response: "accept" });
        for (const [from, to] of [[cara, dev], [dev, cara]]) {
            const res = await from.post("/friends/requests", { toUserId: to.id });
            expect(res.status).to.equal(409);
            expect(res.body.error).to.equal("You're already friends.");
        }
        expect(await Friendship.countDocuments({ userIds: { $all: [cara.id, dev.id] } })).to.equal(1);
    });

    it("only lets the recipient respond, once, and allows a new request after a decline", async () => {
        const eve = await signUp("eve");
        const finn = await signUp("finn");
        const sent = await eve.post("/friends/requests", { toUserId: finn.id });
        const respond = (who, response) => who.post(`/friends/requests/${sent.body.id}/respond`, { response });

        expect((await respond(eve, "accept")).status).to.equal(404);
        expect((await respond(finn, "decline")).status).to.equal(200);
        expect((await respond(finn, "accept")).status).to.equal(404);
        expect((await eve.get("/friends")).body).to.deep.equal([]);

        const again = await eve.post("/friends/requests", { toUserId: finn.id });
        expect(again.status).to.equal(201);
    });

    it("validates ids and responses", async () => {
        const gia = await signUp("gia");
        expect((await gia.post("/friends/requests", { toUserId: "nope" })).status).to.equal(400);
        expect((await gia.post("/friends/requests", {})).status).to.equal(400);
        expect((await gia.post("/friends/requests", { toUserId: String(new Types.ObjectId()) })).status).to.equal(404);
        expect((await gia.post("/friends/requests/nope/respond", { response: "accept" })).status).to.equal(400);
        const badResponse = await gia.post(`/friends/requests/${new Types.ObjectId()}/respond`, { response: "maybe" });
        expect(badResponse.status).to.equal(400);
    });

    it("hides people from search based on their discoverability setting", async () => {
        const [hal, ivy, jo] = [await signUp("hal"), await signUp("ivy"), await signUp("jo")];
        const [, FRIENDS_OF_FRIENDS, NOBODY] = User.DISCOVERABILITY;

        await User.updateOne({ _id: jo.id }, { "settings.discoverability": NOBODY });
        expect((await hal.get(`/users/search?q=${jo.username}`)).body).to.deep.equal([]);

        await User.updateOne({ _id: jo.id }, { "settings.discoverability": FRIENDS_OF_FRIENDS });
        expect((await hal.get(`/users/search?q=${jo.username}`)).body).to.deep.equal([]);
        await Friendship.create({ userIds: [hal.id, ivy.id] });
        await Friendship.create({ userIds: [ivy.id, jo.id] });
        expect((await hal.get(`/users/search?q=${jo.username}`)).body.map(({ id }) => id)).to.deep.equal([jo.id]);
    });

    it("requires a login", async () => {
        expect((await request.execute(app).get("/api/friends/requests")).status).to.equal(401);
        expect((await request.execute(app).post("/api/friends/requests").send({})).status).to.equal(401);
    });
});