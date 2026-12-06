const mongoose = require("mongoose");
const idPlugin = require("./idPlugin");

const objectId = mongoose.Schema.Types.ObjectId;
const REQUEST_STATUS = ["pending", "accepted", "declined"];

const friendRequestSchema = new mongoose.Schema({
    fromUserId: { type: objectId, ref: "User", required: true },
    toUserId: {
        type: objectId,
        ref: "User",
        required: true,
        validate: {
            validator(id) {
                return !id.equals(this.fromUserId);
            },
            message: "You can't add yourself.",
        },
    },
    status: { type: String, enum: REQUEST_STATUS, default: "pending" },
    createdAt: { type: Date, default: Date.now },
}, { collection: "friendRequests", versionKey: false });

friendRequestSchema.index({ toUserId: 1, status: 1 });
// One open request per direction; accepted or declined rows don't block a new one.
friendRequestSchema.index(
    { fromUserId: 1, toUserId: 1 },
    { unique: true, partialFilterExpression: { status: "pending" } },
);
friendRequestSchema.plugin(idPlugin);

const FriendRequest = mongoose.models.FriendRequest || mongoose.model("FriendRequest", friendRequestSchema);
FriendRequest.REQUEST_STATUS = REQUEST_STATUS;

module.exports = FriendRequest;