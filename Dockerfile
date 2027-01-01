FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM build AS api
RUN npm prune --omit=dev
USER node
CMD ["node","--experimental-strip-types","api/node.ts"]
FROM caddy:2-alpine AS web
COPY --from=build /app/dist /srv
COPY infra/Caddyfile /etc/caddy/Caddyfile
