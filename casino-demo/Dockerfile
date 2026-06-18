FROM node:22-alpine

# SQLite viene integrado en Node 22+ (node:sqlite) — sin compiladores nativos

WORKDIR /app
COPY package.json .
RUN npm install --production
COPY . .

EXPOSE 3000
# --enable-source-maps no; el flag suprime el warning experimental de node:sqlite
CMD ["node", "--no-warnings", "server.js"]
