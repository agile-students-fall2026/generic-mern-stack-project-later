const { expect } = require("chai");
const { request } = require("chai-http");
const { Types } = require("mongoose");
const app = require("../app");
const List = require("../models/list");
const { insertFixtures } = require("./support/fixtures");
const { testDb } = require("./support/databaseHooks");
const { authHeader } = require("./helpers/authHeader");

describe("City list routes", function () {
  let seed, paris, nyc, parisList, member, outsider;
  before(async function () {
    this.timeout(30000);
    seed = await insertFixtures();
    paris = seed.cities.find((city) => city.name === "Paris");
    nyc = seed.cities.find((city) => city.name === "New York");
    parisList = seed.lists.find((list) => list.cityId.equals(paris._id));
    member = parisList.ownerId;
    outsider = seed.lists.find((list) => list.cityId.equals(nyc._id)).ownerId;
  });

  function get(path, userId = member) {
    return request.execute(app).get("/api" + path).set(authHeader(String(userId)));
  }

  it("requires a login and returns an empty Home for an account with no memberships", async () => {
    for (const path of ["/lists", `/cities/${paris._id}`, `/cities/${paris._id}/places`]) {
      const response = await request.execute(app).get("/api" + path);
      expect(response.status).to.equal(401);
    }
    const empty = await get("/lists", new Types.ObjectId());
    expect(empty.status).to.equal(200);
    expect(empty.body).to.deep.equal([]);
  });

  it("returns the same header at Home and the city page for the signed-in member", async () => {
    const home = await get("/lists");
    const header = await get(`/cities/${paris._id}`);
    expect(home.status).to.equal(200);
    expect(header.status).to.equal(200);
    expect(home.body).to.deep.equal([header.body]);
    expect(header.body).to.deep.equal({
      id: String(paris._id), name: "Paris", coordinates: paris.coordinates, placeCount: 3,
      members: parisList.memberIds.map((id) => {
        const { name, photoUrl } = seed.users.find((user) => user._id.equals(id));
        return { id: String(id), name, photoUrl };
      }),
    });
    const otherHome = await get("/lists", outsider);
    expect(otherHome.body.map((city) => city.id)).to.deep.equal([String(nyc._id)]);
  });

  it("returns the same 404 for non-members, a pending invite, and unknown cities", async () => {
    for (const suffix of ["", "/places"]) {
      for (const [cityId, user] of [[paris._id, outsider], [nyc._id, member], [new Types.ObjectId(), member], ["unknown", member]]) {
        const result = await get(`/cities/${cityId}${suffix}`, user);
        expect(result.status).to.equal(404);
        expect(result.body).to.deep.equal({ error: "City list not found" });
      }
    }
  });

  it("shows a newly joined list on the next Home, header and places requests", async () => {
    const before = await get("/lists");
    expect(before.body.map((city) => city.id)).to.deep.equal([String(paris._id)]);
    const list = await List.findOne({ cityId: nyc._id });
    await List.updateOne({ _id: list._id }, { $addToSet: { memberIds: member } });
    try {
      const joined = await get("/lists");
      expect(joined.body.map((city) => city.id)).to.have.members([String(paris._id), String(nyc._id)]);
      const header = await get(`/cities/${nyc._id}`);
      expect(header.body).to.deep.equal(joined.body.find((city) => city.id === String(nyc._id)));
      const places = await get(`/cities/${nyc._id}/places`);
      expect(places.status).to.equal(200);
      expect(places.body).to.have.length(5);
    } finally {
      await List.updateOne({ _id: list._id }, { $pull: { memberIds: member } });
    }
  });

  it("sorts by member must-go count then name and ignores another group's saves in the same city", async () => {
    const food = seed.places.find((place) => place.name === "Du Pain et des Idées");
    const save = seed.savedPlaces.find((entry) => entry.placeId.equals(food._id));
    const otherOwner = seed.users.find((user) => user.username === "arjunsh")._id;
    const otherList = await List.create({ cityId: paris._id, ownerId: otherOwner, memberIds: [otherOwner], inviteCode: "PAR-OTHER" });
    await testDb().collection("savedPlaces").insertOne({ listId: otherList._id, placeId: food._id, savedBy: otherOwner });
    await testDb().collection("votes").insertMany([
      { savedPlaceId: save._id, userId: outsider, value: "must-go" },
      { savedPlaceId: save._id, userId: member, value: "must-go" },
    ]);
    const result = await get(`/cities/${paris._id}/places`);
    expect(result.status).to.equal(200);
    expect(result.body.map((row) => row.name)).to.deep.equal(["Sacré-Cœur", food.name, "Merci"]);
    expect(result.body[1]).to.include({ id: String(food._id), cityId: String(paris._id), savedPlaceId: String(save._id), categoryLabel: "Food" });
    expect(result.body[1].tally).to.deep.equal({ "must-go": 1, down: 1, pass: 0 });
    expect(result.body[1].photoUrl).to.equal(save.thumbnailUrl);
    const other = await get(`/cities/${paris._id}/places`, otherOwner);
    expect(other.body.map((row) => row.name)).to.deep.equal([food.name]);
    expect(other.body[0].tally).to.deep.equal({ "must-go": 0, down: 0, pass: 0 });
    expect(other.body[0].photoUrl).to.equal(food.photoUrl);
  });

  it("filters by category and returns an empty array for no matches", async () => {
    const path = `/cities/${paris._id}/places`;
    const food = await get(path + "?category=food");
    expect(food.status).to.equal(200);
    expect(food.body.map((place) => place.name)).to.deep.equal(["Du Pain et des Idées"]);
    const empty = await get(path + "?category=nightlife");
    expect(empty.status).to.equal(200);
    expect(empty.body).to.deep.equal([]);
  });
});
