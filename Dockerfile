FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
# The app has no npm dependencies: drop npm, npx, corepack and yarn from the base image
# (their bundled packages, such as tar, are the only source of CVEs reported by Trivy).
# mariadb-client + postgresql-client: local database clients for the decisions purge
# (TCP to DB_HOST from the UI or broker container, never pod/container exec).
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* \
    && apk upgrade --no-cache \
    && apk add --no-cache mariadb-client postgresql-client
# Aucune dépendance npm : Node natif uniquement.
COPY server.js ./
COPY src ./src
COPY public ./public
EXPOSE 3000
STOPSIGNAL SIGTERM
CMD ["node","server.js"]
