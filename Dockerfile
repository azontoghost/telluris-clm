FROM node:22-alpine

LABEL org.opencontainers.image.title="Telluris CLM Enterprise CLI"
LABEL org.opencontainers.image.source="https://github.com/azontoghost/telluris-clm"
LABEL org.opencontainers.image.licenses="AGPL-3.0-or-later"

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY tsconfig.json ./
COPY src ./src
COPY cli ./cli
COPY benchmarks ./benchmarks

ENTRYPOINT ["npx", "tsx", "cli/telluris-cli.ts"]
