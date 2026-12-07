const mongoose = require("mongoose");
const Friendship = require("../models/friendship");
const FriendRequest = require("../models/friendRequest");
const User = require("../models/User");

const [PENDING, ACCEPTED, DECLINED] = FriendRequest.REQUEST_STATUS;
const REQUEST_RESPONSES = ["accept", "decline"];
const [ACCEPT] = REQUEST_RESPONSES;
const REQUEST_DIRECTION = { SENT: "sent", RECEIVED: "received" };
const PUBLIC_USER_FIELDS = "name username photoUrl";
const GONE = "This request is no longer available.";

const isId = (value) => mongoose.isObjectIdOrHexString(value);
const fail = (status, error) => ({ ok: false, status, error });
const toPublicUser = ({ _id, name, username, photoUrl }) => ({ id: String(_id), name, username, photoUrl });

/** Requests waiting on `userId`, newest first. Shape: { id, from: publicUser, createdAt } */
async function getIncomingRequests(userId) {
    if (!isId(userId)) return [];
    const requests = await FriendRequest.find({ toUserId: userId, status: PENDING })
        .sort({ createdAt: -1 })
        .populate({ path: "fromUserId", model: User, select: PUBLIC_USER_FIELDS })
        .lean();
    return requests
        .filter((item) => item.fromUserId)
        .map((item) => ({ id: String(item._id), from: toPublicUser(item.fromUserId), createdAt: item.createdAt }));
}

/** Returns { ok: true, request } or { ok: false, status, error } so the route just maps it. */
async function sendFriendRequest(fromUserId, toUserId) {
    if (String(fromUserId) === String(toUserId)) return fail(400, "You can't add yourself.");
    if (!isId(fromUserId) || !(await User.exists({ _id: toUserId }))) return fail(404, "User not found.");
    if (await Friendship.exists({ userIds: { $all: [fromUserId, toUserId] } })) {
        return fail(409, "You're already friends.");
    }
    if (await FriendRequest.exists({ fromUserId: toUserId, toUserId: fromUserId, status: PENDING })) {
        return fail(409, "They already sent you a request. Accept it instead.");
    }

    try {
        const request = await FriendRequest.create({ fromUserId, toUserId });
        return { ok: true, request: request.toJSON() };
    } catch (error) {
        // Two clicks racing past the checks above: the unique pending index still catches it.
        if (error.code === 11000) return fail(409, "Request already sent.");
        throw error;
    }
}

/** Only the recipient can respond, and only while it's pending. */
async function respondToRequest(userId, requestId, response) {
    if (!isId(userId)) return fail(404, GONE);
    // One atomic update, so a double-tap can't accept the same request twice.
    const request = await FriendRequest.findOneAndUpdate(
        { _id: requestId, toUserId: userId, status: PENDING },
        { status: response === ACCEPT ? ACCEPTED : DECLINED },
        { returnDocument: "after" },
    );
    if (!request) return fail(404, GONE);

    if (request.status === ACCEPTED) {
        try {
            await Friendship.create({ userIds: [request.fromUserId, request.toUserId] });
        } catch (error) {
            if (error.code !== 11000) throw error; // already friends is fine
        }
    }
    return { ok: true, request: request.toJSON() };
}

/** For search results: Map of other user id -> { id, direction } for each open request either way. */
async function getPendingRequests(viewerId, otherIds) {
    if (!otherIds.length) return new Map();
    const requests = await FriendRequest.find({
        status: PENDING,
        $or: [
            { fromUserId: viewerId, toUserId: { $in: otherIds } },
            { toUserId: viewerId, fromUserId: { $in: otherIds } },
        ],
    }, "fromUserId toUserId").lean();
    return new Map(requests.map((item) => {
        const sent = String(item.fromUserId) === String(viewerId);
        return [
            String(sent ? item.toUserId : item.fromUserId),
            { id: String(item._id), direction: sent ? REQUEST_DIRECTION.SENT : REQUEST_DIRECTION.RECEIVED },
        ];
    }));
}

module.exports = {
    getIncomingRequests,
    sendFriendRequest,
    respondToRequest,
    getPendingRequests,
    toPublicUser,
    PUBLIC_USER_FIELDS,
    REQUEST_RESPONSES,
    REQUEST_DIRECTION,
};