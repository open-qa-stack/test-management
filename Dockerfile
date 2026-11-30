# The image of an instance: the API, the built console and the oqas command, in one process, on the official
# Playwright image at the version the workspace pins, which runs the tests of the repository it is given.
#
#   docker build --build-arg VERSION=0.1.0 --build-arg REVISION=$(git rev-parse HEAD) -t ghcr.io/open-qa-stack/test-management:0.1.0 .
#   docker run --rm -p 127.0.0.1:6727:6727 -v "$PWD:/repository" ghcr.io/open-qa-stack/test-management:0.1.0
ARG PLAYWRIGHT_VERSION=1.64.1

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble AS build
WORKDIR /opt/oqas
RUN npm install --global --ignore-scripts pnpm@10.34.5
COPY . .
# Builds the API and the console, then keeps the dependencies of production alone, and nothing of the tests nor of the docs.
RUN CI=true pnpm install --frozen-lockfile \
  && pnpm build \
  && CI=true pnpm install --frozen-lockfile --prod \
  && find apps packages -mindepth 2 -maxdepth 2 \( -name test -o -name docs \) -type d -prune -exec rm -rf {} + \
  && rm -rf apps/api/dist/test lint docs .github test-durations.json vitest.config.ts sonar-project.properties compose.yaml CLA.md CONTRIBUTING.md Dockerfile

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble
ARG VERSION=0.0.0
ARG REVISION=unknown
LABEL org.opencontainers.image.title="test-management" \
  org.opencontainers.image.source="https://github.com/open-qa-stack/test-management" \
  org.opencontainers.image.licenses="Apache-2.0" \
  org.opencontainers.image.version="${VERSION}" \
  org.opencontainers.image.revision="${REVISION}"
COPY --from=build /opt/oqas /opt/oqas
RUN printf '#!/bin/sh\nexec node /opt/oqas/apps/cli/src/main.ts "$@"\n' > /usr/local/bin/oqas \
  && chmod +x /usr/local/bin/oqas \
  && mkdir /repository \
  && chown pwuser:pwuser /repository
# The test repository is mounted here; the instance keeps its state in its folder .oqas. The user of the Playwright
# image runs it, not root.
WORKDIR /repository
USER pwuser
EXPOSE 6727
ENTRYPOINT ["oqas"]
CMD ["--repository", "/repository", "--ui", "--host", "0.0.0.0", "--port", "6727"]
