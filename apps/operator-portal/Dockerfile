# Build from the repository root:
#   docker build -f apps/operator-portal/Dockerfile -t openfridge-portal .
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/operator-portal/package.json apps/operator-portal/
COPY apps/kiosk/package.json apps/kiosk/
COPY apps/operator-portal/prisma apps/operator-portal/prisma
RUN npm ci --workspace=apps/operator-portal --include-workspace-root=false
COPY apps/operator-portal apps/operator-portal
RUN npm run build --workspace=apps/operator-portal

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/operator-portal/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/operator-portal/.next/static ./apps/operator-portal/.next/static
COPY --from=build --chown=app:app /repo/apps/operator-portal/public ./apps/operator-portal/public
USER app
EXPOSE 3000
CMD ["node", "apps/operator-portal/server.js"]
