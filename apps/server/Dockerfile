# Multi-stage Node 24 Alpine build for @livesplit/server
# Uses Node 24's built-in node:sqlite (zero C++ build toolchain needed)

FROM node:24-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/server/package.json apps/server/tsconfig.json ./apps/server/
COPY apps/web/package.json ./apps/web/

# Install dependencies for shared + server workspaces
RUN npm ci --workspace=@livesplit/shared --workspace=@livesplit/server

# Copy source code and build
COPY packages/shared/src ./packages/shared/src
COPY apps/server/src ./apps/server/src

RUN npm run build --workspace=@livesplit/shared && \
    npm run build --workspace=@livesplit/server

# Production runtime stage
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_PATH=/app/data/livesplit.db

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/server/package.json ./apps/server/package.json
COPY --from=builder /app/apps/server/dist ./apps/server/dist

RUN mkdir -p /app/data

EXPOSE 4000
CMD ["node", "apps/server/dist/index.js"]
