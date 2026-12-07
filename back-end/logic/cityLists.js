const { cities, lists, savedPlaces, users } = require("../data/demoData");

function getUserLists(userId) {
  return lists.filter((list) => list.memberIds.includes(userId));
}

function getCityHeader(list) {
  const city = cities.find((item) => item.id === list.cityId);
  if (!city) return null;

  const members = list.memberIds
    .map((id) => users.find((user) => user.id === id))
    .filter(Boolean)
    .map(({ id, name, photoUrl }) => ({ id, name, photoUrl }));
  const placeCount = savedPlaces.filter((saved) => saved.listId === list.id).length;
  return { id: city.id, name: city.name, coordinates: city.coordinates, placeCount, members };
}

module.exports = { getUserLists, getCityHeader };
