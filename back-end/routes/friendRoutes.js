const express = require("express");
const { body, param } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { currentUserId } = require("../data/demoData");
const { filterFriendsByUsername, getMostSavedByFriends, getFriendProfile } = require("../logic/friends");
const { getFriendsWithSharedCities } = require("../logic/friendQueries");
const {
    getIncomingRequests,
    sendFriendRequest,
    respondToRequest,
    REQUEST_RESPONSES,
} = require("../logic/friendRequest");

const router = express.Router();

function sendResult(res, result, successStatus = 200) {
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(successStatus).json(result.request);
}

router.get("/friends", async (req, res) => {
    // Express 5 turns ?q=a&q=b into an array, so only accept a plain string
    const q = typeof req.query.q === "string" ? req.query.q : "";
    res.json(filterFriendsByUsername(await getFriendsWithSharedCities(req.user.id), q));
});

// Literal paths must come before /friends/:id
router.get("/friends/most-saved", (req, res) => {
    res.json(getMostSavedByFriends(currentUserId));
});

router.get("/friends/requests", async (req, res) => {
    res.json(await getIncomingRequests(req.user.id));
});

router.post(
    "/friends/requests",
    body("toUserId").isMongoId().withMessage("Pick someone to add."),
    validateRequest,
    async (req, res) => sendResult(res, await sendFriendRequest(req.user.id, req.body.toUserId), 201),
);

router.post(
    "/friends/requests/:id/respond",
    param("id").isMongoId().withMessage("This request is no longer available."),
    body("response").isIn(REQUEST_RESPONSES).withMessage("Unknown response."),
    validateRequest,
    async (req, res) => sendResult(res, await respondToRequest(req.user.id, req.params.id, req.body.response)),
);

router.get("/friends/:id", (req, res) => {
    const profile = getFriendProfile(currentUserId, req.params.id);
    if (!profile) return res.status(404).json({ error: "Friend not found" });
    res.json(profile);
});

module.exports = router;