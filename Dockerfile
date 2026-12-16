FROM node:22-bookworm-slim AS build
RUN npm install --global pnpm@11.25.0
WORKDIR /cloudx
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json ./
COPY packages/ packages/
COPY apps/ apps/
RUN pnpm install --frozen-lockfile && pnpm build

FROM node:22-bookworm-slim
WORKDIR /cloudx
COPY --from=build /cloudx /cloudx
COPY db/ db/
USER node
ENV NODE_ENV=production BIND=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node","--import","tsx","apps/api/server.ts"]
