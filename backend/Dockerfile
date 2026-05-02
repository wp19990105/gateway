FROM node:22-alpine
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10 --activate
COPY package.json ./
RUN pnpm install --prod
COPY . .
EXPOSE 8000
CMD ["npx", "tsx", "src/index.ts"]
