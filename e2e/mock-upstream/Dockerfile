FROM node:22-alpine
WORKDIR /app
COPY package.json ./
# No dependencies needed — pure Node.js HTTP
COPY server.ts .
EXPOSE 8090
CMD ["node", "--experimental-strip-types", "server.ts"]
