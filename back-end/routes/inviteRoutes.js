const express = require("express");
const mongoose = require("mongoose");
const { body, param } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const City = require("../models/city");
const List = require("../models/list");
const ListInvite = require("../models/listInvite");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");

const router = express.Router();

// The invitation inbox: pending invites sent to the logged-in user
router.get("/invites", async (req, res) => {
  const invites = await ListInvite.find({ toUserId: req.user.id, status: "pending" })
    .sort({ createdAt: -1 });

  const lists = await List.find({ _id: { $in: invites.map((invite) => invite.listId) } });
  const cities = await City.find({ _id: { $in: lists.map((list) => list.cityId) } });
  const senders = await User.find({ _id: { $in: invites.map((invite) => invite.fromUserId) } });

  const inbox = [];
  for (const invite of invites) {
    const list = lists.find((item) => item._id.equals(invite.listId));
    const city = cities.find((item) => item._id.equals(list?.cityId));
    // Skip invites that point at a list or city we can't find
    if (!list || !city) continue;

    const sender = senders.find((user) => user._id.equals(invite.fromUserId));
    inbox.push({
      id: invite.id,
      cityId: city.id,
      cityName: city.name,
      sender: sender ? {
        id: sender.id,
        name: sender.name,
        username: sender.username,
        photoUrl: sender.photoUrl,
      } : null,
      placeCount: await SavedPlace.countDocuments({ listId: list._id }),
      memberCount: list.memberIds.length,
    });
  }

  return res.json(inbox);
});

const validateRespond = [
  param("id").isMongoId().withMessage("This invite is no longer available."),
  body("response").isIn(["accept", "decline"]).withMessage("Unknown response."),
  validateRequest,
];

router.post("/invites/:id/respond", validateRespond, async (req, res) => {
  const accepting = req.body.response === "accept";
  let cityId = null;
  let found = false;

  // The invite and the list change together, or not at all
  await mongoose.connection.transaction(async (session) => {
    // Only a pending invite sent to me can be answered. Doing this as one update
    // means a double click can't answer the same invite twice.
    const invite = await ListInvite.findOneAndUpdate(
      { _id: req.params.id, toUserId: req.user.id, status: "pending" },
      { status: accepting ? "accepted" : "declined" },
      { session }
    );
    found = Boolean(invite);
    if (!invite) return;

    const list = await List.findById(invite.listId).session(session);
    cityId = list ? list.cityId.toString() : null;

    // $addToSet keeps the member list free of duplicates
    if (accepting && list) {
      await List.updateOne({ _id: list._id }, { $addToSet: { memberIds: req.user.id } }, { session });
    }
  });

  if (!found) {
    return res.status(404).json({ error: "This invite is no longer available." });
  }
  return res.json({ ok: true, cityId });
});

module.exports = router;
