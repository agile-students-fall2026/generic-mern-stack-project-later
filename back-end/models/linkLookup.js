/**
 * Cache of a pasted URL and what we resolved it to.
 * A URL that is not in this collection is the API's not_found. That outcome is not stored here.
 * Collection name in the data model: linkLookups
 */

const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const candidateSchema = new mongoose.Schema(
  {
    placeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Place",
      required: true,
    },
    bestMatch: { type: Boolean, default: false },
  },
  { _id: false }
);

const linkLookupSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    // TikTok is the only source. Instagram lookups are not stored.
    platform: {
      type: String,
      enum: ["TikTok"],
    },
    status: {
      type: String,
      required: true,
      enum: ["found", "ambiguous", "not_found"],
    },
    // Set when status is "found".
    placeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Place",
    },
    thumbnailUrl: { type: String },
    keywords: [String],
    candidates: [candidateSchema],
    fetchedAt: { type: Date, default: Date.now },
  },
  { collection: "linkLookups" }
);

linkLookupSchema.plugin(idPlugin);

module.exports =
  mongoose.models.LinkLookup || mongoose.model("LinkLookup", linkLookupSchema);
