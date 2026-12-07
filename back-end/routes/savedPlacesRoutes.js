/**
 * Body:
 *   { placeId: "p_10" }
 *   { placeId: "p_9", lookup: { platform, url, thumbnailUrl } }
 *
 * placeId is required. lookup is optional.
 */

const express = require("express");
const { body, param } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { VOTE_VALUES, getPlaceVotes, castVote } = require("../logic/votes");
const { prepareLookup, savePlaceToList } = require("../logic/savedPlaces");

const router = express.Router();

router.post("/saved-places", (req, res) => {
  const rawPlaceId = req.body && req.body.placeId;
  const placeId = typeof rawPlaceId === "string" ? rawPlaceId.trim() : "";

  if (!placeId) {
    return res.status(400).json({ error: "Send a placeId." });
  }

  const prepared = prepareLookup(req.body.lookup);
  if (!prepared.ok) {
    return res.status(400).json({ error: prepared.error });
  }

  const result = savePlaceToList({
    placeId,
    lookup: prepared.lookup,
  });

  if (!result.ok && result.reason === "missing_place") {
    return res.status(404).json({ error: "Place not found" });
  }

  // The function says reason "duplicate". HTTP 409 means "already taken".
  // duplicate: true is the flag the page can check. The saved list is unchanged.
  if (!result.ok && result.reason === "duplicate") {
    return res.status(409).json({
      ...result,
      duplicate: true,
      error: "This place is already on your list.",
    });
  }

  // 200 and the same object savePlaceToList() returns.
  // listId is an existing list, or the list this request just created.
  res.json(result);
});

const savedPlaceIdRule = param("id").isMongoId().withMessage("Send a valid saved place id.");

/** Tally + my vote: { savedPlaceId, canVote, myVote, counts } */
router.get("/saved-places/:id/votes", savedPlaceIdRule, validateRequest, async (req, res) => {
  const result = await getPlaceVotes(req.params.id, req.user.id);
  if (!result) return res.status(404).json({ error: "Saved place not found" });
  res.json(result);
});

/** Body: { value } where value is one of VOTE_OPTIONS */
router.put("/saved-places/:id/vote",
  savedPlaceIdRule,
  body("value").isIn(VOTE_VALUES).withMessage(`Vote must be one of: ${VOTE_VALUES.join(", ")}.`),
  validateRequest,
  async (req, res) => {
    const { ok, status, error, ...votes } = await castVote(req.params.id, req.body.value, req.user.id);
    if (!ok) return res.status(status).json({ error });
    res.json({ ok, ...votes });
  }
);

module.exports = router;
