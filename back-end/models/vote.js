const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");
const { VOTE_OPTIONS } = require("../data/demoData");

const objectId = mongoose.Schema.Types.ObjectId;
const VOTE_VALUES = VOTE_OPTIONS.map((option) => option.value);

const voteSchema = new mongoose.Schema({
    savedPlaceId: { type: objectId, ref: "SavedPlace", required: true },
    userId: { type: objectId, ref: "User", required: true },
    value: { type: String, enum: VOTE_VALUES, required: true },
}, { collection: "votes", versionKey: false });

// One vote per user per saved place. Voting again updates value.
voteSchema.index({ savedPlaceId: 1, userId: 1 }, { unique: true });
voteSchema.plugin(idPlugin);

const Vote = mongoose.models.Vote || mongoose.model("Vote", voteSchema);
Vote.VOTE_VALUES = VOTE_VALUES;

module.exports = Vote;