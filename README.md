# Mandai Go 🐾

A mobile, Pokémon-Go-style guest experience for Mandai Wildlife Parks. Guests choose a park, explore its geographically restricted map, discover nearby virtual animals, and then message each animal through a familiar WhatsApp/Telegram-style conversation.

Every animal has a distinct, species-appropriate persona backed by a server-owned wildlife catalog. The guest always sends the first message. There is no automatic greeting, quiz screen, multiple-choice mode, or separate AI tab.

Built for the AWS Kiro workshop. Replies use **Amazon Bedrock Claude** when configured and fall back to a deterministic, scientifically grounded mock persona when Bedrock is unavailable.

## Guest flow

1. **Login** with any demo credentials.
2. **Choose a park**: Singapore Zoo, River Wonders, Bird Paradise, or Night Safari.
3. **Walk its bounded map** with GPS, or use **Demo Walk** when away from Mandai.
4. **Discover an animal** when an encounter opens within 40 metres.
5. **Start the conversation** by sending the animal the first message.
6. **Continue naturally** with facts, curiosity questions, and playful open-ended challenges appearing inside the same chat.

Conversation threads remain separate per animal during the browser session. The latest 12 messages are retained, bubbles show sender identity and local time, a typing state appears while waiting, and duplicate sends are blocked.

## Architecture

```text
Browser
  login + parks + restricted Leaflet map + journal
  unified conversation UI and per-animal session history
          │
          │ POST /api/chat { animalId, message, history }
          ▼
Node + Express
  canonical animal lookup + Unicode validation + bounded history
  persona prompt + response validation + timeout
          │
          ├── Amazon Bedrock Claude
          └── deterministic grounded mock fallback
```

AWS credentials stay on the server. Retired `/api/fact` and `/api/quiz` routes return `404`.

### Grounding and fallback contract

The Bedrock adapter sends one trusted **system instruction** and one separately encoded JSON payload containing the untrusted conversation. Claude must return strict structured JSON with the exact server-owned animal ID and 1–3 sentences selected verbatim from that animal's approved catalog responses. Unknown fields, identity mismatches, unsupported or paraphrased claims, unsafe wildlife advice, quiz-like output, malformed JSON, and unusable text are rejected before anything reaches the browser.

Only one Bedrock invocation is attempted. AWS SDK retries are disabled, and invocation failure, the bounded timeout, abort, malformed output, or failed grounding validation immediately selects the mock fallback.

The deterministic `Mock_Input` is the key-ordered JSON tuple `{ animalId, message, history }`, where `message` and every ordered history entry are already normalized and history contains only `{ role, text }`. Timestamps, message IDs, profile data, response source, and process configuration are excluded. Identical mock input therefore produces byte-for-byte identical output across process starts.

## Run it

Requires Node.js 18 or newer.

```bash
npm install
npm run mock
```

Open `http://localhost:3000`. Mock mode requires no AWS account and is the recommended workshop/demo setup.

### Run with Amazon Bedrock

PowerShell:

```powershell
$env:AWS_REGION = "us-east-1"
$env:AWS_ACCESS_KEY_ID = "..."
$env:AWS_SECRET_ACCESS_KEY = "your-secret-access-key"
npm start
```

The account and region need Claude model access plus `bedrock:InvokeModel` permission. Check the active mode at `http://localhost:3000/api/status`.

| Variable | Default | Purpose |
|---|---|---|
| `AWS_REGION` | `us-east-1` | Bedrock region |
| `BEDROCK_MODEL_ID` | `anthropic.claude-3-haiku-20240307-v1:0` | Model to invoke |
| `BEDROCK_TIMEOUT_MS` | `8000` | Maximum Bedrock wait before fallback |
| `USE_MOCK` | unset | Set to `1` to force deterministic mock replies |
| `PORT` | `3000` | Server port |

## Test it

```bash
npm test
```

The test suite covers Unicode message boundaries, per-animal state transitions, duplicate-send protection, retry behaviour, DOM rendering, persona grounding, deterministic fallback, strict API validation, and retirement of quiz/fact endpoints.

## Demo walkthrough

1. Enter any login details and select **Start exploring**.
2. Select **Walk**, then choose a Mandai park.
3. Confirm the map stays inside that park even when zooming out.
4. Select **Demo Walk** if you are not physically at Mandai.
5. Select **Discover** on the nearby animal encounter.
6. Confirm the conversation is empty and no request is sent automatically.
7. Send a question such as `How do you use tools?` and show the guest bubble, typing state, then character-specific animal reply.
8. Reopen the animal from the wildlife journal and confirm its recent chat remains.

GPS works on `localhost`; phone testing normally requires HTTPS.

## Key files

- `animals.js`: canonical park, species, exhibit, and persona data shared by browser and server
- `app.js`: navigation, bounded maps, GPS encounters, demo walking, journal, and chat integration
- `lib/message-validation.js`: shared Unicode-safe input contract
- `lib/conversation-state.js`: atomic per-animal conversation reducer
- `lib/conversation-ui.js`: messaging UI renderer and retry/duplicate-send controller
- `lib/persona-service.js`: grounded prompts, reply checks, timeout, and deterministic fallback
- `lib/server-app.js`: testable Express API factory
- `server.js`: Bedrock adapter and production startup
- `.kiro/specs/unified-animal-persona-chat/`: Kiro requirements, design, and implementation tasks
