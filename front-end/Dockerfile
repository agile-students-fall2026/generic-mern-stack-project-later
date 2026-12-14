FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
RUN apk add --no-cache jq
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 40-write-config.sh /docker-entrypoint.d/40-write-config.sh
COPY --from=build /app/dist/ /usr/share/nginx/html/
