const { friendRequests, friendships, users } = require("../data/demoData");

const toPublicUser = ({ id, name, username, photoUrl }) => ({ id, name, username, photoUrl });

const areFriends = (a, b) =>
    friendships.some((item) => item.userIds.includes(a) && item.userIds.includes(b));

const findPending = (fromUserId, toUserId) =>
    friendRequests.find(
        (item) => item.fromUserId === fromUserId && item.toUserId === toUserId && item.status === "pending",
    );

/** Requests waiting on `userId`, newest first. Shape: { id, from: publicUser, createdAt } */
function getIncomingRequests(userId) {
    return friendRequests
        .filter((item) => item.toUserId === userId && item.status === "pending")
        .flatMap((item) => {
            const from = users.find((user) => user.id === item.fromUserId);
            return from ? [{ id: item.id, from: toPublicUser(from), createdAt: item.createdAt }] : [];
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Returns { ok: true, request } or { ok: false, status, error } so the route just maps it. */
function sendFriendRequest(fromUserId, toUserId) {
    if (fromUserId === toUserId) return { ok: false, status: 400, error: "You can't add yourself." };
    if (!users.some((user) => user.id === toUserId)) return { ok: false, status: 404, error: "User not found." };
    if (areFriends(fromUserId, toUserId)) return { ok: false, status: 409, error: "You're already friends." };
    if (findPending(fromUserId, toUserId)) return { ok: false, status: 409, error: "Request already sent." };
    if (findPending(toUserId, fromUserId)) {
        return { ok: false, status: 409, error: "They already sent you a request. Accept it instead." };
    }

    const request = {
        // Requests are never deleted, so length-based ids can't collide
        id: `fr_${friendRequests.length + 1}`,
        fromUserId,
        toUserId,
        status: "pending",
        createdAt: new Date().toISOString(),
    };
    friendRequests.push(request);
    return { ok: true, request };
}

/** Only the recipient can respond, and only while it's pending. */
function respondToRequest(userId, requestId, response) {
    const request = friendRequests.find(
        (item) => item.id === requestId && item.toUserId === userId && item.status === "pending",
    );
    if (!request) return { ok: false, status: 404, error: "This request is no longer available." };

    if (response === "accept") {
        if (!areFriends(request.fromUserId, userId)) {
            friendships.push({
                id: `f_${friendships.length + 1}`,
                userIds: [request.fromUserId, userId],
                since: new Date().toISOString().slice(0, 10),
            });
        }
        request.status = "accepted";
    } else {
        request.status = "declined";
    }
    return { ok: true, request };
}

/** For search results: "sent" | "received" | null */
function getRequestStatus(viewerId, otherId) {
    if (findPending(viewerId, otherId)) return "sent";
    if (findPending(otherId, viewerId)) return "received";
    return null;
}

module.exports = { getIncomingRequests, sendFriendRequest, respondToRequest, getRequestStatus };