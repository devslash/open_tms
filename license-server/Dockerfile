# Licence server (licence issuer) for Fleetexia.
# Build context: repository root, because the server imports the shared licence contract.
#   docker compose -f license-server/docker-compose.yml --env-file license-server/.env build
FROM node:24-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json .npmrc* ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY license-server/package.json ./license-server/package.json
RUN npm ci
COPY tsconfig.base.json ./tsconfig.base.json
COPY packages/shared ./packages/shared
COPY license-server ./license-server
RUN npm -w packages/shared run build \
    && npm -w license-server run prisma:generate \
    && npm -w license-server run build
ENV NODE_ENV=production
WORKDIR /app/license-server
USER node
EXPOSE 3100
CMD ["sh", "-c", "npx prisma migrate deploy --schema prisma/schema.prisma && node dist/server.js"]
