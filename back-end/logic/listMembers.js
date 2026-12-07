const mongoose = require("mongoose");
const City = require("../models/city");
const Friendship = require("../models/friendship");
const List = require("../models/list");
const ListInvite = require("../models/listInvite");
const User = require("../models/User");

const PUBLIC_USER_FIELDS = "name username photoUrl";
const DUPLICATE_KEY = 11000;
const isId = (value) => mongoose.isObjectIdOrHexString(value);
const toPublicUser = ({ _id, name, username, photoUrl }) => ({ id: String(_id), name, username, photoUrl });

/** The list `userId` belongs to, or null. Pass a listId or a cityId to narrow it down. */
async function findUserList(userId, { listId, cityId } = {}) {
  if (!isId(userId)) return null;
  const filter = { memberIds: userId };
  if (listId !== undefined) {
    if (!isId(listId)) return null;
    filter._id = listId;
  }
  if (cityId !== undefined) {
    if (!isId(cityId)) return null;
    filter.cityId = cityId;
  }
  return List.findOne(filter).sort({ _id: 1 }).lean();
}

/** Members in list order. Shape: { id, name, username, photoUrl } */
async function getListMembers(list) {
  const users = await User.find({ _id: { $in: list.memberIds } }, PUBLIC_USER_FIELDS).lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  return list.memberIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean)
    .map(toPublicUser);
}

async function getFriends(userId) {
  const friendships = await Friendship.find({ userIds: userId }, "userIds").lean();
  const friendIds = friendships.map(({ userIds }) => userIds.find((id) => String(id) !== String(userId)));
  const friends = await User.find({ _id: { $in: friendIds } }, PUBLIC_USER_FIELDS).lean();
  return friends.map(toPublicUser).sort((a, b) => a.name.localeCompare(b.name));
}

async function getInviteOptions(list, userId) {
  const city = await City.findById(list.cityId, "name").lean();
  if (!city) return null;

  const [members, friends, pending] = await Promise.all([
    getListMembers(list),
    getFriends(userId),
    ListInvite.find({ listId: list._id, status: "pending" }, "toUserId").lean(),
  ]);
  const memberIds = new Set(list.memberIds.map(String));
  const pendingIds = new Set(pending.map((invite) => String(invite.toUserId)));

  return {
    status: "ready",
    cityId: String(city._id),
    cityName: city.name,
    listId: String(list._id),
    ownerId: String(list.ownerId),
    currentUserId: String(userId),
    description: list.description,
    inviteCode: list.inviteCode,
    invitePath: `/join/${list.inviteCode}`,
    members,
    friendsToInvite: friends
      .filter((friend) => !memberIds.has(friend.id))
      .map((friend) => ({ ...friend, alreadyInvited: pendingIds.has(friend.id) })),
  };
}

const toInvite = (invite) => ({
  id: String(invite._id),
  listId: String(invite.listId),
  fromUserId: String(invite.fromUserId),
  toUserId: String(invite.toUserId),
  status: invite.status,
  createdAt: invite.createdAt,
});

/** Returns { ok: true, created: invite[] } or { ok: false, error }. All or nothing for bad recipients. */
async function sendListInvites(list, userId, toUserIds) {
  const recipientIds = [...new Set(toUserIds)];
  const memberIds = new Set(list.memberIds.map(String));
  const friendIds = new Set((await getFriends(userId)).map((friend) => friend.id));
  // Check the whole batch before writing anything.
  if (recipientIds.some((id) => !memberIds.has(id) && !friendIds.has(id))) {
    return { ok: false, error: "You can only invite your friends to this list." };
  }

  const created = [];
  for (const toUserId of recipientIds.filter((id) => !memberIds.has(id))) {
    try {
      const invite = await ListInvite.create({ listId: list._id, fromUserId: userId, toUserId });
      created.push(toInvite(invite));
    } catch (error) {
      // The unique index says this friend already has a pending invite (a retry or a double click).
      if (error.code !== DUPLICATE_KEY) throw error;
    }
  }
  return { ok: true, created };
}

module.exports = { findUserList, getListMembers, getInviteOptions, sendListInvites };
