FROM node:20-slim

WORKDIR /app

# Copy all package files for dependency installation
COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY apps/collector/package.json ./apps/collector/package.json
COPY apps/nlp/package.json ./apps/nlp/package.json
COPY apps/orchestrator/package.json ./apps/orchestrator/package.json
COPY apps/publisher/package.json ./apps/publisher/package.json
COPY apps/renderer/package.json ./apps/renderer/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json

# Install all dependencies
RUN npm install

# Copy all source code
COPY . .

# Generate Prisma client
WORKDIR /app/packages/db
RUN npx prisma generate

# Build everything
WORKDIR /app
RUN npx turbo run build

# Final run
WORKDIR /app/apps/collector
CMD ["npm", "run", "dev"]
