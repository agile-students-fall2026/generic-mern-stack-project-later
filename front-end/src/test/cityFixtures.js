/** API-shaped city lists and ranked places for city and map tests. */

export const placeCategories = [
  { id: 'food', label: 'Food' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'viewpoint', label: 'Viewpoint' },
  { id: 'artsculture', label: 'Arts & Culture' },
  { id: 'nightlife', label: 'Nightlife' },
  { id: 'activities', label: 'Activities' },
  { id: 'other', label: 'Other' },
]

const member = (id, name) => ({ id, name, photoUrl: `https://picsum.photos/seed/${id}/200` })

export const cityHeaders = [
  {
    id: 'c_nyc',
    name: 'New York',
    coordinates: { lat: 40.7128, lng: -74.006 },
    placeCount: 5,
    members: [member('u_3', 'John Logan'), member('u_2', 'Samantha Chen'), member('u_4', 'Tiffany Miller'), member('u_5', 'Arjun Shah')],
  },
  {
    id: 'c_paris',
    name: 'Paris',
    coordinates: { lat: 48.8566, lng: 2.3522 },
    placeCount: 3,
    members: [member('u_1', 'Siyona Goel'), member('u_2', 'Samantha Chen'), member('u_4', 'Tiffany Miller')],
  },
]

/** Cities the signed-in user has joined. A pending New York invite stays off this list. */
export const joinedCityHeaders = cityHeaders.filter((city) => city.id === 'c_paris')

function place(fields) {
  return { photoUrl: `https://picsum.photos/seed/${fields.id}/400`, ...fields }
}

const placesByCity = {
  c_nyc: [
    place({
      id: 'p_1', savedPlaceId: 'sp_1', cityId: 'c_nyc', name: 'Top of the Rock',
      categoryId: 'viewpoint', categoryLabel: 'Viewpoint', neighborhood: 'Midtown',
      coordinates: { lat: 40.7593, lng: -73.9794 },
      tally: { 'must-go': 4, down: 0, pass: 0 },
    }),
    place({
      id: 'p_2', savedPlaceId: 'sp_2', cityId: 'c_nyc', name: "Joe's Pizza",
      categoryId: 'food', categoryLabel: 'Food', neighborhood: 'Greenwich Village',
      coordinates: { lat: 40.7306, lng: -74.0021 },
      tally: { 'must-go': 3, down: 0, pass: 1 },
    }),
    place({
      id: 'p_3', savedPlaceId: 'sp_3', cityId: 'c_nyc', name: 'Artists & Fleas',
      categoryId: 'shopping', categoryLabel: 'Shopping', neighborhood: 'Williamsburg',
      coordinates: { lat: 40.7197, lng: -73.9599 },
      tally: { 'must-go': 0, down: 2, pass: 0 },
    }),
    place({
      id: 'p_4', savedPlaceId: 'sp_4', cityId: 'c_nyc', name: 'Comedy Cellar',
      categoryId: 'nightlife', categoryLabel: 'Nightlife', neighborhood: 'Greenwich Village',
      coordinates: { lat: 40.7302, lng: -74.0005 },
      tally: { 'must-go': 0, down: 1, pass: 0 },
    }),
    place({
      id: 'p_5', savedPlaceId: 'sp_5', cityId: 'c_nyc', name: 'The Metropolitan Museum of Art',
      categoryId: 'artsculture', categoryLabel: 'Arts & Culture', neighborhood: 'Upper East Side',
      coordinates: { lat: 40.7794, lng: -73.9632 },
      tally: { 'must-go': 0, down: 0, pass: 0 },
    }),
  ],
  c_paris: [
    place({
      id: 'p_6', savedPlaceId: 'sp_6', cityId: 'c_paris', name: 'Sacré-Cœur',
      categoryId: 'viewpoint', categoryLabel: 'Viewpoint', neighborhood: 'Montmartre',
      coordinates: { lat: 48.8867, lng: 2.3431 },
      tally: { 'must-go': 2, down: 1, pass: 0 },
    }),
    place({
      id: 'p_8', savedPlaceId: 'sp_8', cityId: 'c_paris', name: 'Merci',
      categoryId: 'shopping', categoryLabel: 'Shopping', neighborhood: 'Le Marais',
      coordinates: { lat: 48.8631, lng: 2.3658 },
      tally: { 'must-go': 1, down: 0, pass: 0 },
    }),
    place({
      id: 'p_7', savedPlaceId: 'sp_7', cityId: 'c_paris', name: 'Du Pain et des Idées',
      categoryId: 'food', categoryLabel: 'Food', neighborhood: 'Canal Saint-Martin',
      coordinates: { lat: 48.8718, lng: 2.3634 },
      tally: { 'must-go': 0, down: 1, pass: 0 },
    }),
  ],
}

export function cityHeader(cityId) {
  return cityHeaders.find((city) => city.id === cityId) ?? null
}

export function rankedPlaces(cityId) {
  return placesByCity[cityId] ?? []
}
