/**
 * An invitation onto a list. The invitation inbox reads the pending rows sent to
 * the current user, and the Members screen creates new ones.
 * Collection name in the data model: listInvites
 */

const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const objectId = mongoose.Schema.Types.ObjectId;
const STATUSES = ["pending", "accepted", "declined"];

const listInviteSchema = new mongoose.Schema({
  listId: { type: objectId, ref: "List", required: true },
  fromUserId: { type: objectId, ref: "User", required: true },
  toUserId: { type: objectId, ref: "User", required: true, index: true },
  status: { type: String, enum: STATUSES, default: "pending", required: true },
  createdAt: { type: Date, default: Date.now },
}, { collection: "listInvites", versionKey: false });

// Nobody can invite themselves
listInviteSchema.pre("validate", function () {
  if (this.fromUserId && this.toUserId && this.fromUserId.equals(this.toUserId)) {
    this.invalidate("toUserId", "You can't invite yourself.");
  }
});

// A person can only have one pending invite to a given list
listInviteSchema.index(
  { listId: 1, toUserId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

listInviteSchema.plugin(idPlugin);

module.exports = mongoose.models.ListInvite || mongoose.model("ListInvite", listInviteSchema);
module.exports.STATUSES = STATUSES;
