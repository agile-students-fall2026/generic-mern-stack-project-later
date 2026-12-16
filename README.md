# Later

**Live app: http://134.209.170.97** (open it on your phone)

The live site runs on a DigitalOcean Droplet. nginx serves the built front-end and forwards `/api` requests to the Express back-end, which uses MongoDB Atlas. To run Later on your own machine, see [Run Later locally](#run-later-locally).

## Project Description
Later is a mobile web app for the places you and your friends keep sending each other but never get around to visiting. Instead of letting restaurant recommendations, thrift stores, and weekend ideas disappear in a group chat, you can paste a TikTok link into Later. The app identifies the place and adds it to a shared list and map for the right city. If it cannot identify the place, you can choose from suggested matches or search for it yourself.

Each city list has its own group of friends. Members can browse places on a map or in a list and vote “must-go,” “down for it,” or “hard pass.” Later brings the places your group is excited about into view, so when you finally have a free evening, you have somewhere to start.

### Product Vision Statement
Later helps friends turn places they discover online into places they actually visit. It makes saving a place effortless and helps a group see where everyone wants to go, starting with students exploring a city together.

## Team Members
- [Aashma Varma](https://github.com/aachoyo)
- [Siyona Goel](https://github.com/siyona-goel)
- [Zainab Aamer](https://github.com/ZainabAamer)
- [Aleena Leghari](https://github.com/aleenaleghari)
- [Inoo Jung](https://github.com/ij2298-oss)

## How the Project Came to be
As NYU students, we get the opportunity to study away in different countries for some semesters. In order to make the best of it, we often send our friends links to places we are dying to go to. However, even after sending each other all these suggestions, we always end up at our regular spot, completely forgetting about the place we wanted to go to, and then complaining that we do the same thing every time. We have reels saved from months ago about the thrift store in NYC that we mutually agreed was a must-go when we landed, but it's week 5 of classes and we've barely left Manhattan. And it's way too many taps to open Google Maps, type the name of the place, drop a pin and save it, especially when we're in the mood of doomscrolling. So the tiktoks pile up in the chat and nothing happens. The place never gets saved anywhere you'd actually look again, and even if it does get saved, nobody knows when to go, or if we should go at all.

This barrier led to the birth of Later.

### Instructions on how to contribute to Later can be found in the [CONTRIBUTING.md](https://github.com/agile-students-fall2026/generic-mern-stack-project-later/blob/master/CONTRIBUTING.md) file.

## Run Later locally

Install Git and Node.js 26.5.1 with npm. You also need a GitHub
account with read access to this repository. Check your installed tools with
`git --version`, `node --version`, and `npm --version`.

### 1. Clone the repository

```bash
git clone https://github.com/agile-students-fall2026/generic-mern-stack-project-later.git
cd generic-mern-stack-project-later
```

### 2. Set up the database (MongoDB Atlas)

The backend stores its data in MongoDB Atlas. Ask a teammate to add you to the
Atlas project and give you your own database username and password. Never
commit these.

**Which values to use:** the team shares one real `.env` in the team messenger
(cluster address, `JWT_SECRET`, Google keys). Paste those into `back-end/.env`
and `front-end/.env` (created in the steps below). The one thing that is yours
alone is your Atlas database username and password: put them into
`MONGODB_URI` and `MONGODB_URI_TEST` in place of the shared ones. Never post
these anywhere public or commit them.

1. In Atlas, click **Connect** on the cluster, choose **Drivers**, and copy
   the connection string. It looks like
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/`.
2. Put your username and password into the string. If the password has special
   characters such as `@` or `#`, URL-encode them.
3. Add the database name after the host. Use `later` for development and
   `later-test` for tests, for example
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/later`.
4. In Atlas, open **Network Access** and make sure your current IP address is
   allowed. If the backend says the connection failed, this is the usual cause.

### 3. Start the backend

From the repository root, run:

```bash
cd back-end
npm install
cp .env.example .env
```

Open `back-end/.env` and fill in the values:

`back-end/.env` keys:

| Variable | What to put |
| --- | --- |
| `PORT` | Leave as `3000`. |
| `MONGODB_URI` | Your connection string ending in `/later`. |
| `MONGODB_URI_TEST` | Your connection string ending in `/later-test`. The tests refuse to run on any other database. |
| `JWT_SECRET` | Any long random string, for example the output of `openssl rand -hex 32`. |
| `JWT_EXPIRES_IN` | Leave as `30d`, the team default. A login lasts 30 days. |
| `GOOGLE_PLACES_API_KEY` | See [Google setup](#google-setup). Optional for most work. |
| `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API. For local work use `http://localhost:5173` (use the port Vite prints). |

Fill the `later` database with demo data, then start the server. **Seeding
replaces everything in the shared `later` database, so tell your team first.**

```bash
npm run seed
npm run dev
```

Leave this terminal running. Open <http://localhost:3000/api/config> to verify
that the backend returns JSON. The seeded demo users all have the password
`password123`, for example the username `siyona`.

### 4. Start the frontend

Open a second terminal at the repository root and run:

```bash
cd front-end
npm install
cp .env.example .env
npm run dev
```

Open the **Local** URL printed by Vite. Keep both servers running while you
use the app. If you change the backend port, update `VITE_API_URL` in
`front-end/.env` to match and restart the frontend.

`front-end/.env` keys (all public, so no secrets):

| Variable | What to put |
| --- | --- |
| `VITE_API_URL` | Leave as `http://localhost:3000`. |
| `VITE_GOOGLE_MAPS_API_KEY` | See [Google setup](#google-setup). |
| `VITE_GOOGLE_MAP_ID` | See [Google setup](#google-setup). |
| `VITE_MAP_TILE_URL` | Optional. Leave empty to use OpenStreetMap. |
| `VITE_MAP_ATTRIBUTION` | Optional. Leave empty unless you set a tile URL. |

Copy each environment example once during setup. Share private configuration
values directly with teammates and keep real `.env` files out of Git.
Variables prefixed with `VITE_` are visible in the browser, so use them
only for public configuration.

### 5. Run backend tests and coverage

In another terminal at the repository root, run:

```bash
cd back-end
npm test
npm run coverage
```

The coverage command runs the tests and prints a coverage summary.

### 6. Build the frontend

From the repository root, run:

```bash
cd front-end
npm run build
```

Vite writes the production build to `front-end/dist/`.

## Deployment

The live app runs on a single DigitalOcean Droplet (Ubuntu):

- nginx serves the built front-end (the output of `npm run build`) and forwards `/api` requests to the Express back-end.
- The back-end reads `back-end/.env` when it starts. The front-end reads `front-end/.env.production` at build time, which leaves `VITE_API_URL` empty so the browser calls the API on the same origin.
- The production database is MongoDB Atlas.

Environment variable names (values are never committed and are shared with the admins through the team messenger):

- `back-end/.env`: `PORT`, `MONGODB_URI`, `MONGODB_URI_TEST`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GOOGLE_PLACES_API_KEY`, `CORS_ORIGINS`
- `front-end/.env`: `VITE_API_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`

See `back-end/.env.example`, `front-end/.env.example` and [docs/production-secrets.md](docs/production-secrets.md). Restart the back-end after editing `back-end/.env`, and rebuild the front-end after editing `front-end/.env`.

## Google setup

Google keys are optional. Without them the app still runs, but place search
and the map are limited.

1. Open the [Google Cloud Console](https://console.cloud.google.com/), create
   or pick a project, and turn on billing for it (Google requires this even for
   the free tier). Ask a teammate for the shared project if we have one.
2. Open **APIs & Services > Library** and enable **Places API (New)** and
   **Maps JavaScript API**.
3. Open **APIs & Services > Credentials**, click **Create credentials > API
   key**, and create two keys. Restrict each one: the Places key to
   **Places API (New)**, and the Maps key to **Maps JavaScript API** and to
   `http://localhost:5173/*` (use the port Vite prints).
4. Open **Google Maps Platform > Map Management** and create a **Map ID**
   (map type: JavaScript, vector).
5. Fill in the values:

| File | Variable | Value |
| --- | --- | --- |
| `back-end/.env` | `GOOGLE_PLACES_API_KEY` | The Places key. Without it, looking up a place from a link returns a 503 error and 3 `createFlow` tests fail. |
| `front-end/.env` | `VITE_GOOGLE_MAPS_API_KEY` | The Maps key. This is visible in the browser, so restrict it as in step 3. |
| `front-end/.env` | `VITE_GOOGLE_MAP_ID` | The Map ID. Without the key or ID the map shows "The map is unavailable" and a plain list of places. |

Restart both servers after editing a `.env` file.

## Troubleshooting

- **`MONGODB_URI is missing`**: `back-end/.env` does not exist or the value is empty.
- **`MongoDB connection failed`**: check the username and password, and that your IP is allowed in Atlas **Network Access**.
- **`mocha: command not found`**: run `npm install` in `back-end`.
- **`Another Mocha run is using later-test. Retry after it finishes.`**: only one person can run `npm test` at a time because everyone shares the test database. Wait for the other run to finish and try again. If it still says this after 5 minutes, the other run crashed and the lock has expired on its own, so run it again.
- **`MONGODB_URI_TEST must select later-test`**: the test connection string must end in `/later-test`.
- **Browser shows a CORS error or requests are blocked**: set `CORS_ORIGINS` in `back-end/.env` to the origin Vite prints (for example `http://localhost:5173`) and restart the back-end.
