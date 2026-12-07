/**
 * Voting. One vote per member per saved place; only list members' votes count.
 */

const mongoose = require("mongoose");
const List = require("../models/list");
const SavedPlace = require("../models/savedPlace");
const Vote = require("../models/vote");

const { VOTE_VALUES } = Vote;

/** { "must-go": 0, down: 0, pass: 0 }, built from the shared vote options. */
function emptyTally() {
    return Object.fromEntries(VOTE_VALUES.map((value) => [value, 0]));
}

/** The saved place's list members, and whether userId is one of them. null if the saved place or list is gone. */
async function findVotingList(savedPlaceId, userId) {
    if (!mongoose.isObjectIdOrHexString(savedPlaceId)) return null;
    const saved = await SavedPlace.findById(savedPlaceId, "listId").lean();
    const list = saved && await List.findById(saved.listId, "memberIds").lean();
    if (!list) return null;
    return {
        savedPlaceId: saved._id,
        memberIds: list.memberIds,
        canVote: list.memberIds.some((id) => id.equals(userId)),
    };
}

async function countVotes(savedPlaceId, memberIds) {
    const rows = await Vote.aggregate([
        { $match: { savedPlaceId, userId: { $in: memberIds }, value: { $in: VOTE_VALUES } } },
        { $group: { _id: "$value", count: { $sum: 1 } } },
    ]);
    const counts = emptyTally();
    for (const { _id, count } of rows) counts[_id] = count;
    return counts;
}

async function summarize({ savedPlaceId, memberIds, canVote }, myVote) {
    return { savedPlaceId: String(savedPlaceId), canVote, myVote, counts: await countVotes(savedPlaceId, memberIds) };
}

/** { savedPlaceId, canVote, myVote, counts } or null if the saved place / list is gone. */
async function getPlaceVotes(savedPlaceId, userId) {
    const target = await findVotingList(savedPlaceId, userId);
    if (!target) return null;
    const mine = target.canVote
        ? await Vote.findOne({ savedPlaceId: target.savedPlaceId, userId }, "value").lean()
        : null;
    return summarize(target, mine?.value ?? null);
}

/**
 * { ok: true, savedPlaceId, canVote, myVote, counts }
 * { ok: false, status: 404 | 403, error }
 * The route checks that value is one of VOTE_VALUES.
 */
async function castVote(savedPlaceId, value, userId) {
    const target = await findVotingList(savedPlaceId, userId);
    if (!target) return { ok: false, status: 404, error: "Saved place not found" };
    if (!target.canVote) return { ok: false, status: 403, error: "Only list members can vote." };

    // Upsert on the unique key: a second vote replaces the first instead of adding a row.
    await Vote.updateOne(
        { savedPlaceId: target.savedPlaceId, userId },
        { $set: { value } },
        { upsert: true, runValidators: true },
    );
    return { ok: true, ...(await summarize(target, value)) };
}

module.exports = { VOTE_VALUES, emptyTally, getPlaceVotes, castVote };