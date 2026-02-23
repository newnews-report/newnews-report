FROM node:20-slim

# Install ffmpeg for the merger worker
RUN apt-get update && apt-get install -y ffmpeg && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY apps/collector/package.json ./apps/collector/package.json
COPY apps/nlp/package.json ./apps/nlp/package.json
COPY apps/orchestrator/package.json ./apps/orchestrator/package.json
COPY apps/merger/package.json ./apps/merger/package.json
COPY apps/renderer/package.json ./apps/renderer/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN npm install

COPY . .

WORKDIR /app/packages/db
RUN npx prisma generate

WORKDIR /app
RUN npx turbo run build

WORKDIR /app/apps/merger
CMD ["npm", "run", "dev"]
