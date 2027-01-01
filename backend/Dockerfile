# Backend Dockerfile
# Build context must be the repository root (npm workspaces monorepo), e.g.:
#   docker build -f backend/Dockerfile --build-arg BUILD_PROFILE=client -t fleetexia-backend .
#   docker build -f backend/Dockerfile --build-arg BUILD_PROFILE=demo   -t fleetexia-backend:demo .
#
# BUILD_PROFILE=client (default) leaves the demo seed routes and demo scripts out of the bundle;
# BUILD_PROFILE=demo keeps them. The profile is compiled in, not read from the runtime environment.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* .npmrc* ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY license-server/package.json ./license-server/package.json
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --maxsockets=3

FROM node:24-alpine AS build
ARG BUILD_PROFILE=client
RUN apk add --no-cache openssl
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm -w packages/shared run build
RUN npm -w backend run prisma:generate
ENV BUILD_PROFILE=${BUILD_PROFILE}
RUN npm -w backend run build

# Production deps only (backend + shared). Avoids hoisting frontend/dev deps into runtime image.
FROM node:24-alpine AS proddeps
WORKDIR /app
COPY package.json package-lock.json* .npmrc* ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY license-server/package.json ./license-server/package.json
RUN npm ci --omit=dev --workspace=@open-tms/shared --workspace=@open-tms/backend --include-workspace-root=false --ignore-scripts --no-audit --no-fund --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --maxsockets=3 \
    && npm cache clean --force

FROM node:24-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY --from=proddeps /app/node_modules ./node_modules
# Prisma client is generated during build (prisma CLI is dev dep), copy generated artifacts.
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/backend/package.json ./backend/package.json
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/prisma ./backend/prisma
COPY backend/entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh && chown -R node:node /app
USER node
WORKDIR /app/backend
EXPOSE 3001
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", "dist/index.js"]
