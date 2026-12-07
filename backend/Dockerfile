# syntax=docker/dockerfile:1

# ── base ─────────────────────────────────────────────────────
FROM node:22-alpine AS base
# npm 10 crashes on vitest's peer cycle (arborist "edgesOut"); npm 11 is required.
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
# hadolint ignore=DL3018
RUN npm install -g npm@11 && apk add --no-cache tini
WORKDIR /app

# ── deps: all dependencies, cached by lockfile ───────────────
FROM base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN --mount=type=cache,target=/root/.npm npm ci

# ── build: compile; also used by the one-off `migrate` service (has prisma CLI) ──
FROM deps AS build
COPY . .
RUN npm run build

# ── prod-deps: runtime dependencies only ─────────────────────
FROM deps AS prod-deps
RUN npm prune --omit=dev

# ── runtime: same image runs the API (default) or the worker ──
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER 1000
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
