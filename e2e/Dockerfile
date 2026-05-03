FROM mcr.microsoft.com/playwright:v1.59.1-noble
WORKDIR /app
COPY package.json pnpm-lock.yaml* ./
RUN corepack enable && corepack prepare pnpm@10 --activate && \
    pnpm install --frozen-lockfile --registry=https://registry.npmmirror.com
COPY playwright.config.ts tsconfig.json ./
COPY helpers/ ./helpers/
COPY fixtures/ ./fixtures/
COPY tests/ ./tests/
CMD ["npx", "playwright", "test"]
