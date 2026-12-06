const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const objectId = mongoose.Schema.Types.ObjectId;
const listSchema = new mongoose.Schema({
  cityId: { type: objectId, ref: "City", required: true, index: true },
  ownerId: { type: objectId, ref: "User", required: true, index: true },
  memberIds: {
    type: [{ type: objectId, ref: "User" }],
    required: true,
    index: true,
    validate: {
      validator(members) {
        return members.some((id) => id && id.equals(this.ownerId));
      },
      message: "The owner must be a list member.",
    },
  },
  description: String,
  inviteCode: { type: String, required: true, trim: true, unique: true },
  createdAt: { type: Date, default: Date.now },
}, { collection: "lists", versionKey: false });

listSchema.plugin(idPlugin);

module.exports = mongoose.models.List || mongoose.model("List", listSchema);
