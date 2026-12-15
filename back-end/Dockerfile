FROM node:26-bookworm-slim

WORKDIR /app

# Not a secret. Makes npm skip devDependencies.
# Database, JWT, and Google values are injected at container start.
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

EXPOSE 3000

USER node

CMD ["node", "server.js"]
