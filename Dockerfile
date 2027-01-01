FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
# The build needs no native modules, so skip compiling the test database (sqlite3)
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY shared ./shared
COPY --from=build /app/dist ./dist
EXPOSE 8080
CMD ["node", "server/index.js"]
