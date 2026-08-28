# Technical Steering

## Runtime
- Browser: plain HTML, CSS, and JavaScript with Leaflet 1.9.4
- Server: Node.js 18+ and Express
- Model: Amazon Bedrock Claude through `@aws-sdk/client-bedrock-runtime`
- Tests: Node test runner, strict assertions, jsdom, fast-check, and supertest

## Core contracts
- `POST /api/chat` accepts `{ animalId, message, history }`
- `animalId` must exactly match the server catalog
- `message` is NFC-normalized, trimmed, valid Unicode, and 1 to 500 Unicode scalars
- `history` contains 1 to 12 `{ role, text }` entries and ends with the current guest message
- Success returns only `{ reply, source }`, where source is `bedrock` or `mock`
- Retired `/api/fact` and `/api/quiz` routes return 404

## Reliability and safety
Commit pending state before network effects, so all duplicate event paths collapse to one request. Keep one thread per animal, cap each at 12 messages, retain the guest bubble on failure, and retry without duplicating it. Build model prompts exclusively from the canonical server catalog. Make one bounded Bedrock attempt, then use deterministic mock output on invocation failure, timeout, or unusable output.

## Commands
```bash
npm install
npm test
USE_MOCK=1 npm start
```

Tests must terminate without watch mode and must never require AWS credentials or live Bedrock access.
