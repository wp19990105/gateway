FROM registry.cn-hangzhou.aliyuncs.com/lumina-gateway/playwright:v1.59.1-noble
WORKDIR /app
COPY package.json pnpm-lock.yaml* ./
RUN npm config set registry https://registry.npmmirror.com && \
    npm install -g pnpm@10.33.2 && \
    pnpm install --frozen-lockfile
COPY playwright.config.ts tsconfig.json ./
COPY helpers/ ./helpers/
COPY fixtures/ ./fixtures/
COPY tests/ ./tests/
CMD ["npx", "playwright", "test"]
