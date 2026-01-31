FROM node:18-alpine

WORKDIR /app

COPY package.json ./

RUN npm install

COPY index.js logger.js ./

EXPOSE 10000

CMD ["node", "index.js"]
