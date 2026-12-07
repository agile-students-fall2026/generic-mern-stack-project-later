/**
 * One place a user has been to. The friend profile counts these.
 * Collection name in the data model: visits
 */

const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const objectId = mongoose.Schema.Types.ObjectId;

const visitSchema = new mongoose.Schema({
    userId: { type: objectId, ref: "User", required: true, index: true },
    placeId: { type: objectId, ref: "Place", required: true },
    visitedAt: { type: Date, default: Date.now },
}, { collection: "visits", versionKey: false });

visitSchema.plugin(idPlugin);

module.exports = mongoose.models.Visit || mongoose.model("Visit", visitSchema);