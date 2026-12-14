# Docker for the front end and the API

- Date: December 13, 2026
- Status: Decision recorded for review. This spike adds no Dockerfile, Compose file, or application change.
- Deploy context: [Sprint 4 deployment](../../instructions-4-deployment.md) (DigitalOcean droplet; a containerized deploy is extra credit). Local `npm run dev` stays the way to work on the app.

## Decision

Run **two containers**, wired by **Compose**, on the droplet.

| Container | Image | What it runs | What it receives at start |
| --- | --- | --- | --- |
| `web` | Build the Vite app, then serve `dist/` with the official nginx image | Static React app, and a reverse proxy for `/api/` | Browser-public values only, written into a `config.js` the image does not contain |
| `api` | `node:26` (same major as the README) | `node server.js` | `back-end` secrets, from a gitignored env file on the host |

Compose is the thing that starts them together on one private network. The droplet publishes **port 80 on `web` only**. `api` listens on port 3000 inside that network and is not published on the host. MongoDB stays on Atlas; there is no database container.

Nothing that changes between a laptop and the droplet is written into either image. Secrets never enter the `web` container. The browser values never enter the `api` image, and they are not passed as Vite build arguments.

## What the repo does today

Two processes, two env files, both gitignored (root `.gitignore` ignores `.env`):

| | Front end | API |
| --- | --- | --- |
| Run | `vite` / `vite build` (`front-end/package.json`) | `node server.js` (`back-end/server.js`) |
| Config file | `front-end/.env` from `.env.example` | `back-end/.env` from `.env.example` |
| How code reads it | `import.meta.env.VITE_*` in `client.js`, `GoogleMapCanvas.jsx`, `LeafletCanvas.jsx` | `process.env` after `require("dotenv").config()` |
| Values | `VITE_API_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`, `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION` | `PORT`, `MONGODB_URI`, `MONGODB_URI_TEST`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GOOGLE_PLACES_API_KEY` |

`server.js` connects to Mongo, then listens. The default bind is all interfaces, which is what a container network needs. `GET /api/config` is public (`requireAuth.js`), so it can be a health check. `app.js` ends with a JSON 404 for every other path, and `express.static` only serves `back-end/public` (a small demo folder, not the React app). The UI is a `BrowserRouter` app (`front-end/src/main.jsx`), so paths such as `/login` have to be answered by whoever serves `index.html`.

Vite replaces `import.meta.env.VITE_*` with strings while it builds. Those strings are then inside the JavaScript in the image. [Vite's env docs](https://vite.dev/guide/env-and-mode) say the same thing, and they say `VITE_*` values are not a place for secrets. The Google Maps key is still a browser key (anyone who loads the page can see it); referrer restrictions on the key are what limit it. The reason to keep it out of the image is so one image can run on a laptop and on the droplet, and so rotating the key does not require a rebuild.

`dotenv` does not override variables that are already set, unless `override: true` is passed. [dotenv](https://github.com/motdotla/dotenv) documents that. `server.js` calls `config()` with no override, so a container environment wins over a `.env` file. Production should not have that file in the image at all. A missing `.env` does not throw.

Root `.gitignore` also ignores `package-lock.json`, and neither package has a lockfile in the tree. An image built with `npm install` can drift. Committing both lockfiles is a prerequisite for a reproducible image (`npm ci`). That gitignore change is separate from this decision.

## Why two containers

The two processes fail differently, ship on different bases (nginx vs Node), and hold different config.

`web` is the only process allowed to see browser config, because it writes that config into a file the browser downloads. `api` is the only process allowed to see `MONGODB_URI`, `JWT_SECRET`, and `GOOGLE_PLACES_API_KEY`. If one process had both, the script that writes `config.js` could emit a secret by reading the wrong variable. Split containers make that a wiring error you can see in the Compose file, rather than a filter inside one entrypoint.

nginx owns the public site:

- `/api/` is proxied to `http://api:3000` (Compose DNS name). The upstream name is fixed in the nginx config. It is not an environment variable.
- Every other path uses `try_files` back to `index.html`, so React Router routes work. The API's JSON 404 stays behind the proxy and does not swallow `/login`.

The browser then calls a relative `/api/...`. Production no longer needs `VITE_API_URL`. Local Vite is a different origin (`http://localhost:5173` calling `http://localhost:3000`), and `app.use(cors())` in `app.js` already allows that. Leave CORS in place for local dev.

A single container that runs Express and also serves `front-end/dist` would put both env sets in one process. A single container that runs nginx and Node needs a process manager, and the health check can no longer tell which of the two stopped. Either shape still needs the runtime `config.js` step below, because the browser cannot read the container's environment.

## Why Compose

Compose is what declares the private network, the single published port, the restart policy, the health check, and which env file each service gets. On the droplet the deploy command is `docker compose up -d --build` from the repo root.

This does not need Swarm, Kubernetes, or a container registry. Images can be built on the droplet. Two handwritten `docker run` commands would recreate the network and the env wiring that Compose already expresses.

There is no Compose `version:` key. Current Compose ignores it.

`depends_on` with `condition: service_healthy` waits until `api` is actually listening. That listen happens only after Mongo connects (`server.js`), so a bad Atlas URI fails the health check instead of nginx coming up against a dead proxy. The check can be Node's built-in `fetch` against `http://127.0.0.1:3000/api/config` inside the `api` image. The slim Node image does not include `curl`.

Do not seed from the container command. `npm run seed` replaces the shared `later` database. Seeding stays a manual step, the same as local setup.

## How values get in without being baked in

"Baked in" means the value is in an image layer or in the image config. `COPY` of a `.env` file is a layer. A later `rm` hides the file at runtime and leaves the bytes in the earlier layer. `ENV` and build `ARG` are stored in image metadata and show up in `docker history` and `docker image inspect`. [Docker's build-variable docs](https://docs.docker.com/build/building/variables/) say `ARG` and `ENV` are the wrong place for secrets.

A value passed when the container **starts** is stored on that running container. It is visible to `docker inspect` on the host. It is not in the image, so it is not copied when the image is rebuilt, retagged, or saved. That is the bar for this spike.

### `api`: env file at start

The Dockerfile copies source, installs production dependencies, and sets `CMD ["node", "server.js"]`. It may set `ENV NODE_ENV=production` so `npm` omits dev dependencies. That value is not a secret.

It does not contain `ENV` lines for `MONGODB_URI`, `JWT_SECRET`, or `GOOGLE_PLACES_API_KEY`. It does not take those as `ARG`. A `.dockerignore` next to the Dockerfile excludes `.env`, `.env.*`, `node_modules`, and `coverage`. Git's ignore rules do not apply to `docker build`; without that file, `COPY . .` packs `back-end/.env` into a layer even though Git does not track it.

Compose attaches the host file at start:

```yaml
services:
  api:
    build: ./back-end
    env_file:
      - ./back-end/.env
    expose:
      - "3000"
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/config').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 10s
      timeout: 3s
      retries: 5
    restart: unless-stopped
```

`env_file` is runtime configuration. It is not a build argument, and Compose does not pass it into `docker build` unless `build.args` says so. This file should not list `build.args`.

The droplet's `back-end/.env` is the same kind of private file the team already shares in messenger, copied onto the server by hand, never committed. The running API needs `MONGODB_URI`, `JWT_SECRET`, and `GOOGLE_PLACES_API_KEY`. `PORT` can stay `3000`. `JWT_EXPIRES_IN` can be omitted; `utils/token.js` already defaults to `30d`. Leave `MONGODB_URI_TEST` off the droplet file. Tests run with `npm test` on a machine that has that URI, not in the deployed container.

`server.js` can stay as it is. `dotenv` fills only what the environment does not already have, and in this container the file it looks for is absent.

Atlas network access has to allow the droplet's IP. That is unchanged by packing the API in a container.

### `web`: generate `config.js` when the container starts

The image build runs `npm run build` with no `VITE_*` variables and no `.env` in the build context (`.dockerignore` again). The JavaScript in the image therefore has no droplet URL and no Maps key. `client.js` still contains the string `http://localhost:3000` as its code fallback. That fallback is for local dev and for a broken config file. It is not the deployed API address.

The nginx stage copies `dist/` and a static site config. The proxy target is the Compose name `api`, written in the config as a normal hostname, so this file does not need env substitution. Keeping `$uri` out of an `envsubst` template avoids the class of bug where nginx's own `$host` / `$uri` variables get eaten. The official image can substitute `/etc/nginx/templates/*.template` at start ([nginx image README](https://github.com/docker-library/docs/blob/master/nginx/README.md)); this site config does not need that feature.

The image also copies a script into `/docker-entrypoint.d/`, which the official entrypoint runs, in lexical order, before nginx. A script named `40-write-config.sh` runs after `20-envsubst-on-templates.sh`. On start it writes `/usr/share/nginx/html/config.js` from the container environment. That write lands in the container's writable layer, not in the image.

The file is a JSON object assigned to `window.__RUNTIME_CONFIG__`. Values have to be JSON-encoded (`jq --arg` is enough; install `jq` in the nginx stage). A quoted map attribution must not be able to break out of the script.

```js
window.__RUNTIME_CONFIG__ = {
  "apiBase": "",
  "googleMapsApiKey": "",
  "googleMapId": "",
  "mapTileUrl": "",
  "mapAttribution": ""
}
```

`apiBase: ""` means "same origin" (`/api/...` through nginx). Empty map fields keep today's fallbacks: Google maps show the unavailable state (`GoogleMapCanvas.jsx`), and tiles stay OpenStreetMap (`LeafletCanvas.jsx`).

Compose passes only those public values, from the gitignored front-end env file the team already uses:

```yaml
  web:
    build: ./front-end
    ports:
      - "80:80"
    env_file:
      - ./front-end/.env
    depends_on:
      api:
        condition: service_healthy
    restart: unless-stopped
```

The entrypoint reads `VITE_API_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`, `VITE_MAP_TILE_URL`, and `VITE_MAP_ATTRIBUTION` from that environment and writes the keys above. For the droplet, `VITE_API_URL` is left empty so `apiBase` is `""`. The names stay `VITE_*` so there is one env file format. Vite has already finished by the time those variables exist; they are inputs to the entrypoint only.

`front-end/.env` must not be forwarded to the `api` service. `back-end/.env` must not be forwarded to `web`.

`index.html` has to load `/config.js` with a plain script tag before the module script. A module runs after classic scripts that appear above it, so `window.__RUNTIME_CONFIG__` exists before `client.js` and the map components read it. The app should read runtime config first and use `import.meta.env` when a field is absent, which is the local `npm run dev` case (no generated file). `??` treats `""` as a real value, so an empty `apiBase` stays relative and does not fall through to `http://localhost:3000`.

`LeafletCanvas.jsx` currently reads the tile URL at module scope. That still works if the script tag is first. The follow-up change should read `window.__RUNTIME_CONFIG__` at that same point, and keep the OpenStreetMap default when the field is empty.

### Checks that the image is clean

After a build, before trusting a deploy:

```sh
docker image inspect --format "{{range .Config.Env}}{{println .}}{{end}}" <api image>
docker image inspect --format "{{range .Config.Env}}{{println .}}{{end}}" <web image>
```

Compose names the images from the project directory and the service (`<directory>-api`, `<directory>-web`) unless `image:` sets one. Expected extra setting on the api image: `NODE_ENV=production`, plus the base image `PATH`. No Mongo URI, JWT secret, or Google key. The web image should not list those either. The public map values show up on `docker inspect` of the **running** `web` container and in the generated `config.js` served to the browser. They do not show up on `docker image inspect`.

Also confirm the build context did not smuggle a file in: `docker run --rm --entrypoint sh <api image> -c "ls -a"` has no `.env`.

`docker compose config` prints resolved env values to the terminal. That output is a secret. It does not belong in an issue or a log paste.

## Application changes this decision depends on

These are the follow-up, not part of this spike:

1. Commit `front-end/package-lock.json` and `back-end/package-lock.json`, and stop ignoring them, so the Dockerfiles can `npm ci`.
2. Add `back-end/Dockerfile`, `back-end/.dockerignore`, `front-end/Dockerfile`, `front-end/.dockerignore`, `front-end` nginx config, `40-write-config.sh`, and a root `compose.yaml` in the shape above. Shell scripts checked in from Windows need LF line endings; a CRLF shebang fails in the Linux image.
3. Teach `client.js`, `GoogleMapCanvas.jsx`, and `LeafletCanvas.jsx` to prefer `window.__RUNTIME_CONFIG__`, and add the `config.js` script tag ahead of the module in `index.html`.
4. Point the droplet's front-end env file at an empty `VITE_API_URL`. Keep `http://localhost:3000` in the local front-end `.env` used with `npm run dev`.

Entrypoints do not run `npm run seed`.

## Alternatives

| Option | Why it loses |
| --- | --- |
| One container, Express serves `dist/` | One process holds Atlas, JWT, the Places key, and the writer for browser `config.js`. The API's catch-all JSON 404 also has to learn React routes. |
| One container, nginx and Node under a process manager | Two failure modes, one health check. The env split is still an honor system inside the entrypoint. |
| `VITE_*` as Docker build args | Vite writes them into the bundle. Each environment is a different image, and the values are in `docker history`. |
| `ENV` / `COPY .env` in the Dockerfile | The value is in the image config or a layer. Deleting the file in a later instruction does not remove the layer. |
| Two `docker run` commands and no Compose | Same two images, with the network, port, restart policy, and env files re-specified by hand. |
| Swarm secrets or Kubernetes | The deploy target is one droplet. Compose `env_file` already keeps the values out of the image. |
| A public `GET /api/client-config` instead of `config.js` | Also keeps the values out of the web image. The map components need the values synchronously on first paint, and the browser values are already public, so generating `config.js` in `web` matches the code that exists. |
| MongoDB as a third Compose service | The app already uses Atlas. A local database would be a second source of data for the team. |

## Droplet shape

Install Docker Engine and the Compose plugin on the droplet. Clone the repo. Copy the two `.env` files into `back-end/` and `front-end/` on the server (messenger, then the server; not Git). Allow the droplet IP in Atlas. From the repo root:

```sh
docker compose up -d --build
```

Open `http://<droplet>/` and `http://<droplet>/api/config`. The second request is what proves the proxy, not only the static files. A direct connection to port 3000 from the public internet should fail, because that port is not published.

Local development does not go through this path. Two terminals, `npm run dev`, and the gitignored `.env` files stay the daily workflow.

## What this spike did not do

- No image was built and no container was run. Docker was not required to choose the shape; the choice follows from how Vite, dotenv, Express, and the nginx image actually take configuration.
- No Dockerfile or `compose.yaml` was added.
- The lockfile gitignore was not changed.
- The front-end still reads `import.meta.env` only. Until the follow-up lands, a container built from today's `client.js` would call `http://localhost:3000` from the user's browser whenever `VITE_API_URL` was absent at build time.
