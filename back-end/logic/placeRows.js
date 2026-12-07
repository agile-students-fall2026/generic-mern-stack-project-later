/**
 * One row shape for Suggested Matches and manual search.
 * The pages read placeId, name, subtitle, categoryId, categoryLabel,
 * neighborhood, photoUrl, and bestMatch.
 */

const { categories } = require("../data/demoData");

const OTHER = categories.find((category) => category.id === "other");

function categoryLabel(categoryId) {
    return (categories.find((category) => category.id === categoryId) || OTHER).label;
}

function placeRow(place, bestMatch = false) {
    const label = categoryLabel(place.categoryId);
    const neighborhood = place.neighborhood || "";
    return {
        placeId: String(place._id),
        name: place.name,
        subtitle: neighborhood ? `${label} - ${neighborhood}` : label,
        categoryId: place.categoryId,
        categoryLabel: label,
        neighborhood,
        photoUrl: place.photoUrl || "",
        bestMatch,
    };
}

module.exports = { categoryLabel, placeRow };