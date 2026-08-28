# Structure Steering

```text
index.html                         mobile screens and conversation markup
styles.css                        shared mobile styling and message layout
animals.js                        canonical parks, species, coordinates, and personas
app.js                            exploration flow and conversation integration
server.js                         Bedrock adapter and executable startup
lib/message-validation.js         shared browser/server Unicode contract
lib/conversation-state.js         pure per-animal reducer and bounded store
lib/conversation-ui.js            DOM renderer, submission, typing, and retry
lib/persona-service.js            prompt, reply checks, timeout, deterministic mock
lib/server-app.js                 injectable Express API factory
test/*.test.js                    unit, property, DOM, service, and API tests
.kiro/specs/<feature>/             Kiro requirements, design, and tasks
.kiro/steering/                    durable product, technical, and structure context
```

## Conventions
- Keep browser-compatible shared modules in a small UMD wrapper and CommonJS on Node.
- Keep side effects out of reducers and validation helpers.
- Inject response services, clocks, request IDs, and network functions in tests.
- Render all guest/model text through `textContent`, never `innerHTML`.
- Resolve animal identity and grounding server-side from exact IDs.
- Keep map, GPS, discovery, and journal code in `app.js` unchanged unless required for chat integration.
