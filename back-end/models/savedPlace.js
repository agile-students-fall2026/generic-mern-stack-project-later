/**
 * One place saved onto one list.
 * The unique index is the duplicate check: the same place cannot be saved twice on the same list.
 * Collection name in the data model: savedPlaces
 */

const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const savedPlaceSchema = new mongoose.Schema(
  {
    listId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "List",
      required: true,
    },
    placeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Place",
      required: true,
    },
    savedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // TikTok is the only source. Instagram saves are not stored.
    sourcePlatform: {
      type: String,
      enum: ["TikTok"],
      default: "TikTok",
    },
    sourceUrl: { type: String, default: "" },
    thumbnailUrl: { type: String },
    savedAt: { type: Date, default: Date.now },
  },
  { collection: "savedPlaces" }
);

// Database rejects a second save of the same place on the same list.
savedPlaceSchema.index({ listId: 1, placeId: 1 }, { unique: true });
savedPlaceSchema.index({ savedBy: 1 });
savedPlaceSchema.index({ listId: 1, savedAt: -1 });

savedPlaceSchema.plugin(idPlugin);

module.exports =
  mongoose.models.SavedPlace || mongoose.model("SavedPlace", savedPlaceSchema);
