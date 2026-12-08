FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

# 1. Copy ONLY the package files and install
COPY package*.json ./
RUN npm ci --omit=dev

# 2. Now copy the rest of the code (the .dockerignore file keeps secrets and junk out)
COPY . .

# Don't run as root inside the container: if the app were ever compromised, it would have fewer rights
USER node

EXPOSE 3000

# Lets Docker and hosting platforms see whether the app is really answering
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# On start: bring the database up to date, then run the server. `exec` lets the server receive stop signals.
CMD ["sh", "-c", "node scripts/migrate.js && exec node src/server.js"]
