# syntax=docker/dockerfile:1
# Build + chạy: npm run docker   (xem README, mục "Chạy bằng Docker")

FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Cài thư viện: chỉ chạy lại khi package.json / package-lock.json đổi.
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Hai biến không bí mật mà Next.js ghi cố định vào bản build; đổi giá trị thì phải build lại.
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY=""
ARG SERVER_ACTION_ALLOWED_ORIGINS=""
# Giữ bộ nhớ đệm biên dịch giữa các lần build để build lại nhanh.
RUN --mount=type=cache,target=/app/.next/cache npm run build

FROM base AS runner
ENV NODE_ENV=production \
    TZ=Asia/Ho_Chi_Minh
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/package.json /app/next.config.mjs ./
COPY --from=builder /app/lib/http/allowed-origins.mjs ./lib/http/allowed-origins.mjs
COPY --from=builder /app/public ./public
# docs/: trợ lý AI đọc lúc chạy. migrations/ + scripts/: dịch vụ migrate dùng.
COPY --from=builder /app/docs ./docs
COPY --from=builder /app/migrations ./migrations
COPY --from=builder /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/.next ./.next
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
