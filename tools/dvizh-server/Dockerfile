FROM node:24-alpine
RUN apk upgrade --no-cache
WORKDIR /app
COPY tools/dvizh-server/server.mjs tools/dvizh-server/
COPY dvizh/rules.js dvizh/
COPY tools/telegram-login.mjs tools/fileenv.mjs tools/
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/pnpm /usr/local/bin/pnpx /usr/local/bin/yarn /usr/local/bin/yarnpkg
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=8080 DVIZH_DB=/data/dvizh.db
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 CMD wget -qO /dev/null -T 3 http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "tools/dvizh-server/server.mjs"]
