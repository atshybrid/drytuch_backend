# Gumasta API — production image (pnpm monorepo)
FROM node:20-bookworm-slim AS build

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

WORKDIR /app

COPY . .

ENV DATABASE_URL=postgresql://postgres:postgres@postgres:5432/gumasta

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @gumasta/database exec prisma generate --schema=prisma/schema.prisma
RUN pnpm --filter @gumasta/types build \
  && pnpm --filter @gumasta/common build \
  && pnpm --filter @gumasta/database build \
  && pnpm --filter @gumasta/api build
RUN pnpm deploy --filter=@gumasta/api --prod /prod/api

FROM node:20-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /prod/api ./

EXPOSE 3000
CMD ["node", "dist/main.js"]
