/**
 * Home "Most saved by friends" (#80) and the Friend's Profile, read from MongoDB (#232).
 * The category labels still come from data/demoData.js, like GET /api/config.
 */

const mongoose = require("mongoose");
const { categories } = require("../data/demoData");
const City = require("../models/city");
const Friendship = require("../models/friendship");
const List = require("../models/list");
const ListInvite = require("../models/listInvite");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");
const Visit = require("../models/visit");
const Vote = require("../models/vote");
const { PUBLIC_USER_FIELDS, toPublicUser } = require("./friendRequest");
const { getFriendIds } = require("./friendQueries");

const [PENDING] = ListInvite.STATUSES;
const MOST_SAVED_LIMIT = 6;
const RECENTLY_SAVED_LIMIT = 5;
// Up to this many savers are named ("Saved by Sam and Tiff"). More are counted ("Saved by 3 friends").
const NAMED_SAVERS = 2;

const isId = (value) => mongoose.isObjectIdOrHexString(value);
const firstName = (fullName) => fullName.trim().split(/\s+/)[0];
const byName = (a, b) => a.name.localeCompare(b.name);
const categoryLabel = (categoryId) =>
    categories.find((category) => category.id === categoryId)?.label ?? "Other";

/** id -> document, so rows can find their place or city without another query. */
async function byId(Model, ids, fields) {
    const rows = await Model.find({ _id: { $in: ids } }, fields).lean();
    return new Map(rows.map((row) => [String(row._id), row]));
}

/** Case-insensitive, ignores a leading "@", empty query returns everyone. */
function filterFriendsByUsername(friends, query = "") {
    const wanted = query.trim().replace(/^@/, "").toLowerCase();
    if (!wanted) return friends;
    return friends.filter((friend) => friend.username.toLowerCase().includes(wanted));
}

/**
 * Places friends saved, only on lists the viewer has joined (#209).
 * A new user with no friends or no lists gets [].
 */
async function getMostSavedByFriends(userId, limit = MOST_SAVED_LIMIT) {
    if (!isId(userId)) return [];
    const [friendIds, myLists] = await Promise.all([
        getFriendIds(userId),
        List.find({ memberIds: userId }, "_id").lean(),
    ]);
    if (!friendIds.length || !myLists.length) return [];

    const saves = await SavedPlace.find({
        savedBy: { $in: friendIds },
        listId: { $in: myLists.map((list) => list._id) },
    }, "placeId savedBy savedAt").lean();

    const byPlace = new Map(); // placeId -> { saverIds: Set, lastSavedAt }
    for (const saved of saves) {
        const key = String(saved.placeId);
        const entry = byPlace.get(key) ?? { saverIds: new Set(), lastSavedAt: saved.savedAt };
        entry.saverIds.add(String(saved.savedBy));
        if (saved.savedAt > entry.lastSavedAt) entry.lastSavedAt = saved.savedAt;
        byPlace.set(key, entry);
    }

    const [places, savers] = await Promise.all([
        byId(Place, [...byPlace.keys()], "name categoryId cityId photoUrl"),
        User.find({ _id: { $in: saves.map((saved) => saved.savedBy) } }, "name").lean(),
    ]);
    const cities = await byId(City, [...places.values()].map((place) => place.cityId), "name");
    savers.sort(byName);

    return [...byPlace.entries()]
        .flatMap(([placeId, { saverIds, lastSavedAt }]) => {
            const place = places.get(placeId);
            if (!place) return [];
            const names = savers
                .filter((saver) => saverIds.has(String(saver._id)))
                .map((saver) => firstName(saver.name));
            return [{
                id: placeId,
                name: place.name,
                categoryId: place.categoryId,
                categoryLabel: categoryLabel(place.categoryId),
                cityName: cities.get(String(place.cityId))?.name ?? "",
                photoUrl: place.photoUrl,
                saveCount: saverIds.size,
                savedByLabel: saverIds.size <= NAMED_SAVERS
                    ? `Saved by ${names.join(" and ")}`
                    : `Saved by ${saverIds.size} friends`,
                lastSavedAt,
            }];
        })
        .sort((a, b) => b.saveCount - a.saveCount || b.lastSavedAt - a.lastSavedAt || a.name.localeCompare(b.name))
        .slice(0, limit);
}

/** Friend's Profile. Returns null for yourself, unknown users, and non-friends (route sends 404). */
async function getFriendProfile(viewerId, friendId, recentLimit = RECENTLY_SAVED_LIMIT) {
    if (!isId(viewerId) || !isId(friendId) || String(viewerId) === String(friendId)) return null;

    const [friend, friendship, myLists] = await Promise.all([
        User.findById(friendId, PUBLIC_USER_FIELDS).lean(),
        Friendship.findOne({ userIds: { $all: [viewerId, friendId] } }, "since").lean(),
        List.find({ memberIds: viewerId }, "cityId memberIds").sort({ _id: 1 }).lean(),
    ]);
    if (!friend || !friendship) return null;

    const hasFriend = (list) => list.memberIds.some((id) => String(id) === String(friendId));
    const sharedLists = myLists.filter(hasFriend);
    const otherLists = myLists.filter((list) => !hasFriend(list));
    const listById = new Map(myLists.map((list) => [String(list._id), list]));

    const [cities, recent, placesSaved, placesVisited, pending] = await Promise.all([
        byId(City, myLists.map((list) => list.cityId), "name"),
        SavedPlace.find({ savedBy: friendId, listId: { $in: sharedLists.map((list) => list._id) } })
            .sort({ savedAt: -1 })
            .limit(recentLimit)
            .lean(),
        SavedPlace.countDocuments({ savedBy: friendId }),
        Visit.countDocuments({ userId: friendId }),
        ListInvite.find({
            toUserId: friendId,
            status: PENDING,
            listId: { $in: otherLists.map((list) => list._id) },
        }, "listId").lean(),
    ]);
    const [places, myVotes] = await Promise.all([
        byId(Place, recent.map((saved) => saved.placeId), "name categoryId photoUrl"),
        Vote.find({ userId: viewerId, savedPlaceId: { $in: recent.map((saved) => saved._id) } }, "savedPlaceId value").lean(),
    ]);
    const voteBySave = new Map(myVotes.map((vote) => [String(vote.savedPlaceId), vote.value]));
    const pendingListIds = new Set(pending.map((invite) => String(invite.listId)));
    const cityOf = (list) => cities.get(String(list.cityId));

    return {
        friend: toPublicUser(friend),
        friendsSince: friendship.since,
        stats: { placesSaved, listsShared: sharedLists.length, placesVisited },
        sharedCities: sharedLists
            .filter(cityOf)
            .map((list) => ({ id: String(list.cityId), name: cityOf(list).name })),
        recentlySaved: recent.flatMap((saved) => {
            const place = places.get(String(saved.placeId));
            if (!place) return [];
            return [{
                savedPlaceId: String(saved._id),
                placeId: String(place._id),
                name: place.name,
                categoryId: place.categoryId,
                cityName: cityOf(listById.get(String(saved.listId)))?.name ?? "",
                sourcePlatform: saved.sourcePlatform,
                thumbnailUrl: saved.thumbnailUrl || place.photoUrl,
                myVote: voteBySave.get(String(saved._id)) ?? null,
            }];
        }),
        invitableLists: otherLists.filter(cityOf).map((list) => ({
            listId: String(list._id),
            cityId: String(list.cityId),
            cityName: cityOf(list).name,
            alreadyInvited: pendingListIds.has(String(list._id)),
        })),
    };
}

module.exports = { filterFriendsByUsername, getMostSavedByFriends, getFriendProfile };