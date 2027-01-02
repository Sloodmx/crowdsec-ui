FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
WORKDIR /app
ENV NODE_ENV=production
# The app has no npm dependencies: drop npm, npx, corepack and yarn from the base image
# (their bundled packages, such as tar, are a source of CVEs reported by Trivy).
# apk upgrade: pick up Alpine security fixes not yet in the base image (busybox CVE-2026-124747).
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* \
    && apk upgrade --no-cache
# Aucune dépendance npm : Node natif uniquement.
COPY server.js ./
COPY src ./src
COPY public ./public
# The container runs as the unprivileged node user (uid/gid 1000). The ./data volume
# must be owned by 1000:1000 on the host (chown -R 1000:1000 ./data).
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "require('net').connect(+process.env.PORT||3000,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))"
CMD ["node","server.js"]
