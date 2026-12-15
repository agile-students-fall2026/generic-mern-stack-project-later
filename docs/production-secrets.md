# Production secrets and access

Variable names only. Real values are never committed. They are sent to the
admins/managers through the team's messenger channel.

## back-end/.env (on the Droplet)

- PORT
- MONGODB_URI (production database)
- MONGODB_URI_TEST (test database, used by CI)
- JWT_SECRET
- JWT_EXPIRES_IN
- GOOGLE_PLACES_API_KEY (server key, back-end only)
- CORS_ORIGINS (comma-separated allowed origins, e.g. the Droplet address)

## front-end/.env (read at build time)

- VITE_API_URL (leave empty in production, nginx forwards /api)
- VITE_GOOGLE_MAPS_API_KEY (browser key)
- VITE_GOOGLE_MAP_ID

Anything starting with VITE_ ends up in the browser, so never put a secret there.

## Setup

1. Create both .env files by hand on the Droplet. Never commit them.
2. MongoDB Atlas network access stays at 0.0.0.0/0, because GitHub Actions
   also needs to reach the test database. That already allows the Droplet.
3. In Google Cloud, add the live address (http://<droplet-ip>/*) to the
   Maps browser key's allowed websites. The server key is restricted by API,
   so it needs no website entry.
4. Restart the back-end after editing back-end/.env, and rebuild the
   front-end after editing front-end/.env.
5. Send the finished .env files to the admins/managers via the messenger.