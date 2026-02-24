FROM oven/bun:1-alpine AS install

WORKDIR /app

# Copy root workspace files
COPY package.json bun.lock bunfig.toml ./

# Copy all workspace package.json files for dependency resolution
COPY apps/api/package.json apps/api/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/s3/package.json packages/s3/package.json

# Install production dependencies
RUN bun install --frozen-lockfile --production

# --- Final stage ---
FROM oven/bun:1-alpine

WORKDIR /app

# Copy installed dependencies
COPY --from=install /app/node_modules node_modules
COPY --from=install /app/apps/api/node_modules apps/api/node_modules
COPY --from=install /app/packages/db/node_modules packages/db/node_modules
COPY --from=install /app/packages/shared/node_modules packages/shared/node_modules
COPY --from=install /app/packages/s3/node_modules packages/s3/node_modules

# Copy root config
COPY tsconfig.json bunfig.toml package.json ./

# Copy source code
COPY apps/api apps/api
COPY packages/db packages/db
COPY packages/shared packages/shared
COPY packages/s3 packages/s3

ENV API_PORT=3001
EXPOSE 3001

CMD ["bun", "apps/api/src/index.ts"]
