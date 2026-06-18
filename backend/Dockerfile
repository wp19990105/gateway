FROM registry.cn-hangzhou.aliyuncs.com/lumina-gateway/node:22-alpine AS build
WORKDIR /app
RUN npm config set registry https://registry.npmmirror.com && \
    npm install -g pnpm@10.33.2
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM registry.cn-hangzhou.aliyuncs.com/lumina-gateway/node:22-alpine
WORKDIR /app
RUN npm config set registry https://registry.npmmirror.com && \
    npm install -g pnpm@10.33.2
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/clickhouse_migrations ./clickhouse_migrations
USER node
EXPOSE 8000
CMD ["node", "dist/index.js"]
