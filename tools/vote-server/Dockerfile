FROM node:24-alpine
WORKDIR /app
COPY tools/vote-server/server.mjs tools/vote-server/
COPY tools/telegram-login.mjs tools/
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=8080 VOTE_DB=/data/vote.db
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 CMD wget -qO /dev/null -T 3 http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "tools/vote-server/server.mjs"]
