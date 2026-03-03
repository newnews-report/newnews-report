FROM node:20-slim

WORKDIR /app

COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY apps/collector/package.json ./apps/collector/package.json
COPY apps/nlp/package.json ./apps/nlp/package.json
COPY apps/orchestrator/package.json ./apps/orchestrator/package.json
COPY apps/publisher/package.json ./apps/publisher/package.json
COPY apps/renderer/package.json ./apps/renderer/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN apt-get update && apt-get install -y ffmpeg && rm -rf /var/lib/apt/lists/*
RUN npm install

COPY . .

WORKDIR /app/packages/db
RUN npx prisma generate

WORKDIR /app
RUN npx turbo run build

WORKDIR /app/apps/publisher
CMD ["npm", "run", "dev"]
