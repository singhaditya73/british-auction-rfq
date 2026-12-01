FROM node:24-alpine AS build

RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @gavel/api...

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm --filter @gavel/api build

FROM node:24-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app /app

WORKDIR /app/apps/api
USER node
EXPOSE 4000

CMD ["node", "dist/server.js"]
