FROM docker.io/library/node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN NODE_OPTIONS=--dns-result-order=ipv4first npm ci --no-audit --no-fund --fetch-retries=5 --fetch-retry-mintimeout=2000 --maxsockets=6

COPY . .
RUN node scripts/patch-expo-manifest-key.mjs

ENV CI=1 \
    EXPO_NO_TELEMETRY=1 \
    EXPO_OFFLINE=1

EXPOSE 8081

CMD ["npx", "expo", "start", "--offline", "--port", "8081", "--no-dev", "--minify"]
