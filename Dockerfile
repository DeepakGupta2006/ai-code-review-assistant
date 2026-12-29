# Backend image for Render. The build context is the repository root, so this file can sit in the root.
FROM node:22-bookworm-slim

# Python and the two Python analysis tools (pylint and bandit) live in their own virtual environment
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv cppcheck \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir pylint bandit
ENV PATH="/opt/venv/bin:$PATH" \
    NODE_ENV=production

WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/src ./src

# Run as the normal "node" user, not as root
USER node
EXPOSE 10000
CMD ["node", "src/index.js"]
