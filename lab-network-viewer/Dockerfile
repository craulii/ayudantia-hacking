FROM node:20-alpine

# iputils: ping   bind-tools: nslookup
RUN apk add --no-cache iputils bind-tools

WORKDIR /app
COPY package.json .
RUN npm install --production
COPY . .

EXPOSE 3001
CMD ["node", "server.js"]
