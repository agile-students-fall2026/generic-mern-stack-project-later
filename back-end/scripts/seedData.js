const bcrypt = require("bcryptjs");
const { Types } = require("mongoose");
const demoData = require("../data/demoData");

// Each entry uses the collection name from docs/data-model.md. Fields omitted
// here pass through from the fixture. Only ids, dates and derived fields change.
const collections = {
  async users({ password, createdAt, ...user }) {
    return { ...user, createdAt: new Date(createdAt), passwordHash: await bcrypt.hash(password, 10) };
  },
  friendships(row, ref) {
    const userIds = row.userIds.map((id) => ref("users", id));
    userIds.sort((left, right) => left.toHexString().localeCompare(right.toHexString()));
    return { ...row, userIds, since: new Date(row.since) };
  },
  friendRequests(row, ref) {
    return { ...row, fromUserId: ref("users", row.fromUserId), toUserId: ref("users", row.toUserId), createdAt: new Date(row.createdAt) };
  },
  cities(row) {
    return row;
  },
  places(row, ref) {
    return { ...row, cityId: ref("cities", row.cityId), coordinatesSource: "authored" };
  },
  lists(row, ref) {
    return {
      ...row,
      cityId: ref("cities", row.cityId),
      ownerId: ref("users", row.ownerId),
      memberIds: row.memberIds.map((id) => ref("users", id)),
      createdAt: new Date(row.createdAt),
    };
  },
  listInvites(row, ref) {
    return {
      ...row,
      listId: ref("lists", row.listId),
      fromUserId: ref("users", row.fromUserId),
      toUserId: ref("users", row.toUserId),
      createdAt: new Date(row.createdAt),
    };
  },
  savedPlaces(row, ref) {
    return {
      ...row,
      listId: ref("lists", row.listId),
      placeId: ref("places", row.placeId),
      savedBy: ref("users", row.savedBy),
      savedAt: new Date(row.savedAt),
    };
  },
  votes(row, ref) {
    return { ...row, savedPlaceId: ref("savedPlaces", row.savedPlaceId), userId: ref("users", row.userId) };
  },
  visits(row, ref) {
    return { ...row, userId: ref("users", row.userId), placeId: ref("places", row.placeId), visitedAt: new Date(row.visitedAt) };
  },
  linkLookups(row, ref) {
    const lookup = { ...row, fetchedAt: new Date() };
    if (row.placeId) lookup.placeId = ref("places", row.placeId);
    if (row.candidates) {
      lookup.candidates = row.candidates.map((item) => ({ ...item, placeId: ref("places", item.placeId) }));
    }
    return lookup;
  },
};

async function buildSeed(fixtures = demoData) {
  const ids = {};
  for (const name of Object.keys(collections)) {
    ids[name] = new Map();
    for (const { id } of fixtures[name]) {
      if (!id || ids[name].has(id)) throw new Error(`Missing or duplicate fixture id in ${name}.`);
      ids[name].set(id, new Types.ObjectId());
    }
  }
  function ref(name, id) {
    const objectId = ids[name].get(id);
    if (!objectId) throw new Error(`Unknown ${name} fixture: ${id}`);
    return objectId;
  }

  const documents = {};
  for (const [name, convert] of Object.entries(collections)) {
    documents[name] = await Promise.all(fixtures[name].map(async ({ id, ...row }) => ({
      _id: ref(name, id),
      ...await convert(row, ref),
    })));
  }
  return documents;
}

module.exports = { buildSeed };
