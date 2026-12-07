const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const objectId = mongoose.Schema.Types.ObjectId;
const sortPair = (ids) => [...ids].sort((a, b) => String(a).localeCompare(String(b)));

const friendshipSchema = new mongoose.Schema({
    userIds: {
        type: [{ type: objectId, ref: "User" }],
        required: true,
        set: sortPair,
        validate: {
            validator: (ids) => ids.length === 2 && !ids[0].equals(ids[1]),
            message: "A friendship needs two different users.",
        },
    },
    since: { type: Date, default: Date.now },
}, { collection: "friendships", versionKey: false });

// Unique on the sorted positions, not on userIds itself: a unique multikey index
// would stop a user from having more than one friend.
friendshipSchema.index({ "userIds.0": 1, "userIds.1": 1 }, { unique: true });
friendshipSchema.index({ userIds: 1 });
friendshipSchema.plugin(idPlugin);

module.exports = mongoose.models.Friendship || mongoose.model("Friendship", friendshipSchema);