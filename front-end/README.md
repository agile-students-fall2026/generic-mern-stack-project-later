# Later front-end

## Local setup

From this directory, use Node.js 24 LTS and run:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Try the saved places at `/city/c_paris`,
the city map at `/city/c_paris?view=map`, or the combined map at `/map`.

```sh
npm test       # City header, map/filter routing and mock-data ranking tests
npm run lint
npm run build
```

## City header (#87)

- The city name, place count, and member avatars are loaded from
  `src/data/mockDataLayer.js`, which derives header data from `demoData.js`. No
  backend is required.
- Clicking the avatars opens `/city/:cityId/members`, the existing route for the
  members screen.
- List/Map buttons update the `view` query parameter, keeping the city and other
  parameters intact. Reloads and browser Back/Forward preserve the selection.
- Map and List render the same saved places and retain the selected category
  when switching views.
- `CityHeader` takes a `city` object with `id`, `name`,
  `placeCount`, and `members` (`id`, `name`, optional `photoUrl`), plus controlled
  `view` and `onViewChange` props. The UI does not own the mock records.
- Unknown city IDs show a not-found message; failed requests provide a retry.

## Ranked city data (#90)

`getRankedCityPlaces(cityId)` in `src/data/mockDataLayer.js` joins the shared
saved places, places, and votes. It returns each saved place with `savedPlaceId`
and a `tally` object containing `must-go`, `down`, and `pass` counts from list
members. Results sort by descending must-go count, then alphabetically by name.
Places without votes remain in the list; missing/empty lists return `[]`.
Like city headers, this selector assumes one demo list per city.

`RankedCityList` renders these results in CityPage. Category filtering preserves
their ranking order.

## Maps and category filters

Both city detail and the Map tab use Google Maps advanced markers. Add the team's
restricted browser key in `VITE_GOOGLE_MAPS_API_KEY` and its map ID in
`VITE_GOOGLE_MAP_ID` to `front-end/.env.local`, then restart Vite on
`http://localhost:5173`. Keep the server-side Places key in the backend.

- Open a city's Map view to see its saved places. Marker colors match the
  category filters. Select a pin to see votes and open place details.
- Open the Map tab to see all joined cities. Switching cities or categories
  fits the map to the visible pins. The URL preserves the selection.
- The Later API supplies cities, categories, places and votes. Places without
  coordinates retain their detail links. If Google Maps fails to load, users
  can still open previews by selecting a place by name.
- Google supplies the basemap and its attribution. Frontend tests mock the SDK
  and exercise marker selection, navigation, filtering and camera changes offline.

## Vite template notes

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
