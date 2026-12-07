const mongoose = require("mongoose");
const City = require("../models/city");
const List = require("../models/list");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");
const Vote = require("../models/vote");
const { emptyTally } = require("./votes");
// VOTE_OPTIONS lists must-go first; ranked lists sort by it.
const [MUST_GO] = Vote.VOTE_VALUES;
const { categories } = require("../data/demoData");

async function getCityHeaders(userId, cityId) {
  if (!mongoose.isObjectIdOrHexString(userId)) return [];
  const filter = { memberIds: userId };
  if (cityId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(cityId)) return [];
    filter.cityId = cityId;
  }

  const lists = await List.find(filter, "cityId memberIds")
    .sort({ _id: 1 })
    .populate({ path: "cityId", model: City, select: "name coordinates" })
    .populate({ path: "memberIds", model: User, select: "name photoUrl" })
    .lean();
  if (!lists.length) return [];

  const counts = await SavedPlace.aggregate([
    { $match: { listId: { $in: lists.map((list) => list._id) } } },
    { $group: { _id: "$listId", count: { $sum: 1 } } },
  ]);
  const countByList = new Map(counts.map(({ _id, count }) => [String(_id), count]));
  return lists.filter((list) => list.cityId).map((list) => ({
    id: String(list.cityId._id),
    name: list.cityId.name,
    coordinates: list.cityId.coordinates,
    placeCount: countByList.get(String(list._id)) ?? 0,
    members: list.memberIds.map(({ _id, name, photoUrl }) => ({ id: String(_id), name, photoUrl })),
  }));
}

async function getRankedPlaces(userId, cityId, categoryId) {
  if (!mongoose.isObjectIdOrHexString(userId) || !mongoose.isObjectIdOrHexString(cityId)) return null;
  const list = await List.findOne({ memberIds: userId, cityId }, "cityId memberIds")
    .populate({ path: "cityId", model: City, select: "_id" })
    .lean();
  if (!list?.cityId) return null;

  const placeFilter = { cityId: list.cityId._id };
  if (categoryId) placeFilter.categoryId = categoryId;

  const tallyFields = Object.fromEntries(Vote.VOTE_VALUES.map((value) =>
    [value, { $sum: { $cond: [{ $eq: ["$value", value] }, 1, 0] } }]));
  const rows = await SavedPlace.aggregate([
    { $match: { listId: list._id } },
    {
      $lookup: {
        from: Place.collection.name, localField: "placeId", foreignField: "_id",
        pipeline: [{ $match: placeFilter }], as: "place",
      }
    },
    { $unwind: "$place" },
    {
      $lookup: {
        from: Vote.collection.name, localField: "_id", foreignField: "savedPlaceId",
        pipeline: [
          { $match: { userId: { $in: list.memberIds } } },
          { $group: { _id: null, ...tallyFields } },
          { $project: { _id: 0 } },
        ],
        as: "counts",
      }
    },
    {
      $project: {
        _id: 0, savedPlaceId: "$_id", id: "$place._id", cityId: "$place.cityId",
        name: "$place.name", categoryId: "$place.categoryId", neighborhood: "$place.neighborhood",
        coordinates: "$place.coordinates", photoUrl: { $ifNull: ["$thumbnailUrl", "$place.photoUrl"] },
        tally: { $ifNull: [{ $first: "$counts" }, emptyTally()] },
      }
    },
    { $sort: { [`tally.${MUST_GO}`]: -1, name: 1, savedPlaceId: 1 } },
  ]).collation({ locale: "en" });

  return rows.map((row) => ({
    ...row,
    categoryLabel: categories.find((category) => category.id === row.categoryId)?.label ?? "Other",
  }));
}

module.exports = { getCityHeaders, getRankedPlaces };
