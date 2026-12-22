FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY --chown=node:node server.mjs LICENSE ./
COPY --chown=node:node docs/kanabridge.wasm docs/kanabridge.mjs docs/lexicon.bin docs/MOZC-LICENSE.txt ./docs/
USER node
ENV HOST=::
EXPOSE 8080
CMD ["node", "server.mjs"]
