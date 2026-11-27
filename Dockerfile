FROM node:26.14.0-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS builder

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build

# A frontend built outside Docker can replace this stage: docker build --build-context app-dist=./dist .
FROM scratch AS app-dist

COPY --from=builder /app/dist /

FROM node:26.13.1-trixie-slim@sha256:615a27817f7b9508f0de73eb1cc8fc8894ab122bee56c1a7a568b72cd1032067 AS server-deps

WORKDIR /app

COPY server/.npmrc server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:26.13.1-trixie-slim@sha256:615a27817f7b9508f0de73eb1cc8fc8894ab122bee56c1a7a568b72cd1032067 AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    PORT=2361 \
    AQUILA_DATA_DIR=/data \
    AQUILA_STATIC_DIR=/app/public

COPY --from=server-deps /app/node_modules ./node_modules
COPY server/package.json ./
COPY server/src ./src
COPY server/drizzle ./drizzle
COPY --from=app-dist / ./public
COPY LICENSE.md NOTICE.md ./public/licenses/

RUN mkdir /data && chown node:node /data
VOLUME /data

USER node

EXPOSE 2361

HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:2361/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "src/main.ts"]