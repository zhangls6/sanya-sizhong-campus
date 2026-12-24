# Zero-dependency Node 22 Alpine container for Sanya No.4 Middle School 3D Campus Tour
FROM node:22-alpine

WORKDIR /app

# Copy only runtime files needed for serving 3D campus + WebSocket multiplayer
COPY package.json LICENSE README.md ./
COPY apps ./apps
COPY packages ./packages
COPY vendor ./vendor

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8123

EXPOSE 8123

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8123) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["sh", "-c", "node apps/demo-campus/server.mjs ${PORT:-8123}"]
