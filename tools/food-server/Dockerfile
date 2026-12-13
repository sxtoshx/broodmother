FROM node:24-alpine
RUN apk upgrade --no-cache
WORKDIR /app
COPY tools/food-server/server.mjs tools/food-server/stats.mjs tools/food-server/push.mjs tools/food-server/apns.mjs tools/food-server/desktop-login.mjs tools/food-server/
COPY tools/fileenv.mjs tools/telegram-login.mjs tools/
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/pnpm /usr/local/bin/pnpx /usr/local/bin/yarn /usr/local/bin/yarnpkg
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=8080 FOOD_DB=/data/food.db FOOD_PHOTOS=/data/photos
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 CMD wget -qO /dev/null -T 3 http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "tools/food-server/server.mjs"]
