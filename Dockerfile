FROM node:24-bookworm-slim AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
COPY shared /app/shared
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app/server
ENV NODE_ENV=production PORT=5080 UPLOAD_DIR=/data/uploads
COPY server/package*.json ./
RUN npm ci --omit=dev && mkdir -p /data/uploads && chown node:node /data/uploads
COPY server/src ./src
COPY server/scripts ./scripts
COPY server/assets ./assets
COPY server/start.js ./
COPY shared /app/shared
COPY --from=client-build /app/client/dist /app/client/dist
USER node
EXPOSE 5080
CMD ["node","start.js"]
