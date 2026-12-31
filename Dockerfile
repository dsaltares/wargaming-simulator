# The production image (design §6): the server, core and their production dependencies, plus
# the built app. Build: docker build -t wargaming-simulator .
# Run: docker run --rm -p 8080:8080 -v wargaming-data:/data \
#   -e BETTER_AUTH_URL=http://localhost:8080 -e BETTER_AUTH_SECRET="$(openssl rand -base64 32)" wargaming-simulator
# Both are required: BETTER_AUTH_URL, the public address, and BETTER_AUTH_SECRET, 32 characters or more.
# The data stays in the volume; a new secret only signs everyone out and voids emailed links.

FROM node:24-slim AS build
WORKDIR /repo
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN corepack enable
COPY . .
RUN yarn install --immutable \
 && yarn workspace @wargaming/app build \
 && yarn workspaces focus @wargaming/server --production
# Gather only what the runtime needs: workspace symlinks in node_modules point at these paths.
RUN mkdir -p /out/packages/app \
 && cp -a package.json node_modules /out/ \
 && cp -a packages/server packages/core /out/packages/ \
 && cp -a packages/app/dist /out/packages/app/ \
 && rm -rf /out/packages/server/test /out/packages/core/test

FROM node:24-slim
ENV NODE_ENV=production \
    PORT=8080 \
    DATABASE_URL=/data/db.sqlite
WORKDIR /app
COPY --from=build /out .
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "packages/server/src/main.ts"]
