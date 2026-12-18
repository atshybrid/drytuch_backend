# DryTuch / Gumasta Next.js shop + admin (production)
FROM node:20-bookworm-slim AS deps
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY apps/web/package.json ./apps/web/
COPY packages/types/package.json ./packages/types/
COPY packages/common/package.json ./packages/common/
COPY packages/thermal-print/package.json ./packages/thermal-print/
RUN pnpm install --frozen-lockfile --filter @gumasta/web...

FROM node:20-bookworm-slim AS build
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json tsconfig.json ./
COPY apps/web ./apps/web
COPY packages/types ./packages/types
COPY packages/common ./packages/common
COPY packages/thermal-print ./packages/thermal-print
ARG NEXT_PUBLIC_API_URL=https://api.gumasta.amoghnya.in
ARG NEXT_PUBLIC_STORE_SLUG=drytuch
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_STORE_SLUG=$NEXT_PUBLIC_STORE_SLUG
RUN pnpm --filter @gumasta/types build \
  && pnpm --filter @gumasta/common build \
  && pnpm --filter @gumasta/thermal-print build
WORKDIR /app/apps/web
RUN pnpm exec next build

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3100
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends wget ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
EXPOSE 3100
CMD ["node", "apps/web/server.js"]
