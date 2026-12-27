FROM node:26.15.1-slim AS build
WORKDIR /app
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/game-kit/package.json packages/game-kit/
COPY packages/games/package.json packages/games/
COPY packages/protocol/package.json packages/protocol/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Both builds are self-contained, so the final image needs no node_modules.
FROM node:26.15.1-slim
WORKDIR /app
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production PORT=8080
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "apps/server/dist/main.mjs"]
