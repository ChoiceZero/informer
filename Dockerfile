FROM node:24-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY package.json package-lock.json LICENSE ./
RUN npm ci --omit=dev
COPY server ./server
COPY public ./public
COPY seed ./seed
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 PORT=4600 INFORMER_DATA=/data
VOLUME /data
EXPOSE 4600
HEALTHCHECK CMD wget -qO- http://127.0.0.1:$PORT/healthz || exit 1
CMD ["node", "server/index.js"]
