const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const coordinatesSchema = new mongoose.Schema({
  lat: { type: Number, required: true, min: -90, max: 90 },
  lng: { type: Number, required: true, min: -180, max: 180 },
}, { _id: false });

const citySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  country: { type: String, required: true, trim: true },
  coordinates: coordinatesSchema,
  googlePlaceId: { type: String, trim: true },
  summary: String,
}, { collection: "cities", versionKey: false });

citySchema.index({ name: 1, country: 1 }, { unique: true });
citySchema.plugin(idPlugin);

module.exports = mongoose.models.City || mongoose.model("City", citySchema);
