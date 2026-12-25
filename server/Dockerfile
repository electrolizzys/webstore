FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3000

# Apply migrations and seed (seed is skipped if products already exist), then start.
CMD ["sh", "-c", "npx knex migrate:latest && npx knex seed:run && node src/index.js"]
