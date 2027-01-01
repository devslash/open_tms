# Frontend Dockerfile
# Build context must be the repository root (npm workspaces monorepo), e.g.:
#   docker build -f frontend/Dockerfile -t fleetexia-frontend .
#
# The runtime image is the unprivileged nginx image: it listens on 8080 as a non-root user.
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
ARG VITE_API_URL=
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/frontend/node_modules ./frontend/node_modules
COPY . .
ENV BUILD_PROFILE=${BUILD_PROFILE}
ENV VITE_API_URL=${VITE_API_URL}
RUN npm -w packages/shared run build
RUN npm -w frontend run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner
USER root
WORKDIR /usr/share/nginx/html
COPY --from=build /app/frontend/dist .
# Fall back to index.html for client-side (React Router) routes, since nginx otherwise 404s on
# any path that isn't a real static file. nginx-unprivileged already listens on 8080 as non-root.
RUN printf '%s\n' \
    'server {' \
    '    listen 8080;' \
    '    charset utf-8;' \
    '    root /usr/share/nginx/html;' \
    '    index index.html;' \
    '    server_tokens off;' \
    '    add_header X-Content-Type-Options "nosniff" always;' \
    '    add_header X-Frame-Options "DENY" always;' \
    '    add_header Referrer-Policy "strict-origin-when-cross-origin" always;' \
    '    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;' \
    '    location / {' \
    '        try_files $uri $uri/ /index.html;' \
    '    }' \
    '    location = /index.html {' \
    '        add_header Cache-Control "no-store";' \
    '        add_header X-Content-Type-Options "nosniff" always;' \
    '        add_header X-Frame-Options "DENY" always;' \
    '        add_header Referrer-Policy "strict-origin-when-cross-origin" always;' \
    '        add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;' \
    '        try_files $uri =404;' \
    '    }' \
    '}' > /etc/nginx/conf.d/default.conf
# Rewrite the API origin baked in at build time with the VITE_API_URL of the running container.
RUN printf '%s\n' \
    '#!/bin/sh' \
    'set -e' \
    'VITE_API_URL="${VITE_API_URL:-http://localhost:3001}"' \
    'find /usr/share/nginx/html -type f -name "*.js" -print0 | xargs -0 sed -i "s|http://localhost:3001|${VITE_API_URL}|g"' \
    > /docker-entrypoint.d/99-envsubst.sh && \
    chmod +x /docker-entrypoint.d/99-envsubst.sh && \
    chown -R 101:101 /usr/share/nginx/html
USER 101
EXPOSE 8080
