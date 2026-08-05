FROM node:20-slim

RUN apt-get update -y && apt-get install -y openssl

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./

RUN npm ci

COPY prisma ./prisma/
RUN npx prisma generate

COPY src ./src

RUN npm run build

EXPOSE 4000

# Start command handles migrations and seeding before starting the application
CMD npx prisma db push && npm run seed && npm start
