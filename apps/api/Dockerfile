# Production image for the Divinifyy API. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t divinifyy-api .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @divinifyy/api...
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @divinifyy/shared build && pnpm --filter @divinifyy/api build
RUN pnpm deploy --filter @divinifyy/api --prod --legacy /out && cp -r apps/api/dist apps/api/drizzle /out/

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out ./
USER node
EXPOSE 4000
# Run migrations as a separate one-off job before rolling out: node dist/db/migrate.js
CMD ["node", "dist/main.js"]
