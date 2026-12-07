/**
 * GET /api/places/:id/card (#287): the "Is this the place?" card, from MongoDB.
 * One response has the card, the duplicate saved row, and the sharing line:
 *   "Goes into your Madrid list. Samantha and Tiffany will see it."
 */

const mongoose = require("mongoose");
const City = require("../models/city");
const LinkLookup = require("../models/linkLookup");
const List = require("../models/list");
const Place = require("../models/place");
const SavedPlace = require("../models/savedPlace");
const User = require("../models/User");
const { categoryLabel } = require("./placeRows");

const isId = (value) => mongoose.isObjectIdOrHexString(value);

function firstName(fullName) {
    return fullName.trim().split(/\s+/)[0];
}

/** ["Samantha", "Tiffany"] becomes "Samantha and Tiffany". */
function formatNameList(names) {
    if (names.length <= 1) return names.join("");
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

async function sharingMessage(cityName, list, userId) {
    const message = `Goes into your ${cityName} list.`;
    const otherIds = list ? list.memberIds.filter((id) => String(id) !== String(userId)) : [];
    if (otherIds.length === 0) return message;

    const users = await User.find({ _id: { $in: otherIds } }, "name").lean();
    const byId = new Map(users.map((user) => [String(user._id), user.name]));
    const names = otherIds.map((id) => byId.get(String(id))).filter(Boolean).map(firstName);
    return names.length ? `${message} ${formatNameList(names)} will see it.` : message;
}

/**
 * null when the place does not exist. An unknown lookupId only drops the
 * link photo and the "From TikTok" tag; the card still loads.
 */
async function getPlaceCard(placeId, lookupId, userId) {
    if (!isId(placeId)) return null;
    const place = await Place.findById(placeId).lean();
    if (!place) return null;

    const [city, lookup, list] = await Promise.all([
        City.findById(place.cityId).lean(),
        isId(lookupId) ? LinkLookup.findById(lookupId).lean() : null,
        isId(userId) ? List.findOne({ cityId: place.cityId, memberIds: userId }).lean() : null,
    ]);
    const duplicate = list ? await SavedPlace.findOne({ listId: list._id, placeId: place._id }) : null;
    const cityName = city ? city.name : "";
    const label = categoryLabel(place.categoryId);
    const platform = (lookup && lookup.platform) || null;

    return {
        placeId: String(place._id),
        name: place.name,
        subtitle: place.neighborhood ? `${label} - ${place.neighborhood}` : label,
        categoryId: place.categoryId,
        categoryLabel: label,
        neighborhood: place.neighborhood || "",
        cityId: String(place.cityId),
        cityName,
        thumbnailUrl: (lookup && lookup.thumbnailUrl) || place.photoUrl || "",
        platform,
        sourceTag: platform ? `From ${platform}` : null,
        duplicate: duplicate ? duplicate.toJSON() : null,
        sharingMessage: await sharingMessage(cityName, list, userId),
    };
}

module.exports = { getPlaceCard };