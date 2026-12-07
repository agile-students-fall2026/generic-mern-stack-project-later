const mongoose = require("mongoose");
const City = require("../models/city");
const Friendship = require("../models/friendship");
const List = require("../models/list");
const User = require("../models/User");
const { PUBLIC_USER_FIELDS, toPublicUser, getPendingRequests } = require("./friendRequest");

const [, FRIENDS_OF_FRIENDS, NOBODY] = User.DISCOVERABILITY;
const byName = (a, b) => a.name.localeCompare(b.name);
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function getFriendIds(userId) {
    const friendships = await Friendship.find({ userIds: userId }, "userIds").lean();
    return friendships.map(({ userIds }) => userIds.find((id) => String(id) !== String(userId)));
}

/** Friends tab (#107). Shape: { id, name, username, photoUrl, sharedCities: string[] } */
async function getFriendsWithSharedCities(userId) {
    if (!mongoose.isObjectIdOrHexString(userId)) return [];
    const friendIds = await getFriendIds(userId);
    if (!friendIds.length) return [];

    const [friends, lists] = await Promise.all([
        User.find({ _id: { $in: friendIds } }, PUBLIC_USER_FIELDS).lean(),
        List.find({ memberIds: userId }, "cityId memberIds")
            .sort({ _id: 1 })
            .populate({ path: "cityId", model: City, select: "name" })
            .lean(),
    ]);
    return friends.map((friend) => ({
        ...toPublicUser(friend),
        sharedCities: lists
            .filter((list) => list.cityId && list.memberIds.some((id) => id.equals(friend._id)))
            .map((list) => list.cityId.name),
    })).sort(byName);
}

/** Of `candidateIds`, the ones who are friends with at least one of `friendIds`. */
async function withMutualFriend(candidateIds, friendIds) {
    if (!candidateIds.length || !friendIds.length) return new Set();
    const links = await Friendship.find({
        $and: [{ userIds: { $in: candidateIds } }, { userIds: { $in: friendIds } }],
    }, "userIds").lean();
    const wanted = new Set(candidateIds.map(String));
    return new Set(links.flatMap(({ userIds }) => userIds.map(String)).filter((id) => wanted.has(id)));
}

/** Search (#185). Non-friends whose username matches, respecting discoverability. Empty query returns []. */
async function searchNonFriends(userId, query = "") {
    const wanted = query.trim().replace(/^@/, "").toLowerCase();
    if (!wanted || !mongoose.isObjectIdOrHexString(userId)) return [];

    const friendIds = await getFriendIds(userId);
    const matches = await User.find({
        _id: { $nin: [userId, ...friendIds] },
        username: { $regex: escapeRegex(wanted) }, // usernames are stored lowercase
        "settings.discoverability": { $ne: NOBODY },
    }, `${PUBLIC_USER_FIELDS} settings.discoverability`).lean();

    const needsMutual = matches.filter((user) => user.settings?.discoverability === FRIENDS_OF_FRIENDS);
    const mutual = await withMutualFriend(needsMutual.map((user) => user._id), friendIds);
    const visible = matches.filter((user) =>
        user.settings?.discoverability !== FRIENDS_OF_FRIENDS || mutual.has(String(user._id)));

    const pending = await getPendingRequests(userId, visible.map((user) => user._id));
    return visible
        .map((user) => ({ ...toPublicUser(user), pendingRequest: pending.get(String(user._id)) ?? null }))
        .sort(byName);
}

module.exports = { getFriendIds, getFriendsWithSharedCities, searchNonFriends };