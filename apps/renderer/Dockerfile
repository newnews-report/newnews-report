FROM node:20

RUN apt-get update && apt-get install -y \
    libnss3 \
    libdbus-1-3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    ffmpeg \
    fonts-noto-cjk \
    fonts-nanum \
    fonts-nanum-extra \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY apps/collector/package.json ./apps/collector/package.json
COPY apps/nlp/package.json ./apps/nlp/package.json
COPY apps/orchestrator/package.json ./apps/orchestrator/package.json
COPY apps/publisher/package.json ./apps/publisher/package.json
COPY apps/renderer/package.json ./apps/renderer/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN npm install

COPY . .

WORKDIR /app/packages/db
RUN npx prisma generate

WORKDIR /app
RUN npx turbo run build

WORKDIR /app/apps/renderer
CMD ["npm", "run", "worker"]
