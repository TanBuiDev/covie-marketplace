FROM node:24-bookworm-slim AS build
WORKDIR /workspace
RUN npm install --global pnpm@11.27.1
COPY apps/web-mercur/package.json apps/web-mercur/pnpm-lock.yaml apps/web-mercur/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/web-mercur/ ./
ENV COVIE_STANDALONE=true COVIE_API_INTERNAL_URL=http://api:8080 NEXT_TELEMETRY_DISABLED=1
RUN pnpm build && test -s .next/standalone/server.js

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:c1326ce1aad4b976dce3a3da8b7eb5c8328e635e312309a7a0e5319d1470be0d AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=10001:10001 /workspace/.next/standalone ./
COPY --from=build --chown=10001:10001 /workspace/.next/static ./.next/static
COPY --from=build --chown=10001:10001 /workspace/public ./public
USER 10001:10001
EXPOSE 3000
CMD ["server.js"]
