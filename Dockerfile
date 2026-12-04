FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
# Aucune dépendance npm : Node natif uniquement.
COPY server.js ./
COPY src ./src
COPY public ./public
EXPOSE 3000
STOPSIGNAL SIGTERM
CMD ["node","server.js"]
