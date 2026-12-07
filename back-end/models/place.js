/**
 * A place the app can show, saved or not.
 * Collection name in the data model: places
 */

const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const CATEGORY_IDS = [
  "food",
  "shopping",
  "viewpoint",
  "artsculture",
  "nightlife",
  "activities",
  "other",
];

// lat/lng live inside the place. No separate _id for this object.
const coordinatesSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const addressComponentSchema = new mongoose.Schema(
  {
    longText: { type: String, default: "" },
    shortText: { type: String, default: "" },
    types: { type: [String], default: [] },
  },
  { _id: false }
);

const placeSchema = new mongoose.Schema({
  cityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "City",
    required: true,
    index: true,
  },
  // Permanent. Leave this field off the document until a Places lookup fills it.
  // unique + sparse: one Google id, and many places with no Google id yet.
  googlePlaceId: {
    type: String,
    unique: true,
    sparse: true,
  },
  googlePlaceIdCheckedAt: { type: Date },
  name: { type: String, required: true },
  categoryId: {
    type: String,
    required: true,
    enum: CATEGORY_IDS,
  },
  neighborhood: { type: String },
  // Save reads locality and country from here. This is not a formatted address.
  addressComponents: [addressComponentSchema],
  coordinates: coordinatesSchema,
  // Required only for the 30-day Places cache. Authored pins do not need it.
  coordinatesFetchedAt: {
    type: Date,
    required: function coordinatesFetchedAtRequired() {
      return this.coordinatesSource === "places";
    },
  },
  coordinatesSource: {
    type: String,
    enum: ["authored", "places"],
  },
  photoUrl: { type: String },
});

placeSchema.plugin(idPlugin);

module.exports = mongoose.models.Place || mongoose.model("Place", placeSchema);
