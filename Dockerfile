# Snake Clash: the game and its online server in one small container.
#   docker build -t snake-clash .
#   docker run -p 8787:8787 -v snake-data:/data snake-clash
FROM node:22-alpine AS build
WORKDIR /src
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
COPY packages/content/package.json packages/content/
COPY packages/sim/package.json packages/sim/
COPY apps/client/package.json apps/client/
COPY apps/server/package.json apps/server/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DATA_DIR=/data
WORKDIR /app
COPY --from=build /src/dist/server dist/server
COPY --from=build /src/dist/client dist/client
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "dist/server/main.mjs"]
