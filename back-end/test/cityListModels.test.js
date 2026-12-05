const assert = require("node:assert/strict");
const { Types } = require("mongoose");
const City = require("../models/city");
const List = require("../models/list");

describe("City model", () => {
  it("uniquely identifies a city by name and country", () => {
    assert.ok(City.schema.indexes().some(([keys, options]) =>
      keys.name === 1 && keys.country === 1 && options.unique));
  });

  it("preserves the optional place id and serializes the center without internal ids", async () => {
    const city = new City({ name: "New York", country: "United States", coordinates: { lat: 40.7, lng: -74 }, googlePlaceId: "example" });
    await city.validate();
    const json = city.toJSON();
    assert.equal(json.id, city._id.toHexString());
    assert.ok(!Object.hasOwn(json, "_id"));
    assert.equal(json.googlePlaceId, "example");
    assert.deepEqual(json.coordinates, { lat: 40.7, lng: -74 });
  });

  it("rejects an incomplete or out-of-range center", async () => {
    for (const coordinates of [{ lng: 0 }, { lat: 91, lng: 0 }]) {
      await assert.rejects(new City({ name: "Paris", country: "France", coordinates }).validate());
    }
  });
});

describe("List model", () => {
  const cityId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();

  it("indexes list lookups and makes invitation codes unique", () => {
    const indexes = List.schema.indexes();
    for (const field of ["memberIds", "ownerId", "cityId"]) {
      assert.ok(indexes.some(([keys]) => keys[field] === 1), field);
    }
    assert.ok(indexes.some(([keys, options]) => keys.inviteCode === 1 && options.unique));
  });

  it("uses ObjectId references in storage and string ids in JSON", async () => {
    const list = new List({ cityId, ownerId, memberIds: [ownerId], inviteCode: "PAR-001" });
    await list.validate();
    assert.ok(list.memberIds[0].equals(ownerId));
    const json = JSON.parse(JSON.stringify(list));
    assert.equal(json.id, list._id.toHexString());
    assert.equal(json.cityId, cityId.toHexString());
    assert.deepEqual(json.memberIds, [ownerId.toHexString()]);
    assert.ok(!Object.hasOwn(json, "_id"));
  });

  it("requires the owner to be in memberIds", async () => {
    const list = new List({ cityId, ownerId, memberIds: [new Types.ObjectId()], inviteCode: "NYC-001" });
    await assert.rejects(list.validate(), /owner must be a list member/);
  });
});
