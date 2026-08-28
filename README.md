# Mandai Go 🐾

A Pokémon-Go-style guest experience for Mandai Wildlife Parks. Guests use a
simple demo login, see their explorer avatar, choose **Walk**, and select one of
four Mandai parks. Each park opens a dedicated, geographically restricted map.
GPS proximity triggers virtual animal encounters, after which guests can collect
the animal, receive personalised facts and quizzes, and chat with it using AI.

Built for the AWS Kiro workshop. AI requests use **Amazon Bedrock** (Claude),
with a built-in mock mode so the full demo works without AWS access.

## Guest flow

1. **Login** — visual demo only; any name/password works.
2. **Home** — shows a basic guest avatar with bottom icons for Walk and Profile.
   Profile is intentionally a placeholder.
3. **Choose a park** — Singapore Zoo, River Wonders, Bird Paradise, or Night Safari.
4. **Walk the selected map** — the map is locked to that park's bounds and cannot
   be zoomed or panned out to the rest of Singapore.
5. **Encounter wildlife** — getting within 40 metres automatically triggers the
   nearby animal encounter. Demo Walk simulates this when GPS is unavailable.
6. **Learn and play** — discover the animal, try an AI quiz, get a personalised
   fact, or ask the animal a question.

## Architecture

```text
Browser (login, home, park selection, restricted Leaflet map)
   │  POST /api/fact | /api/quiz | /api/chat
   ▼
Node + Express (server.js)          keeps AWS credentials off the client
   │  InvokeModel
   ▼
Amazon Bedrock (Claude)             falls back to mock content on failure
```

## Run it

Requires Node.js 18 or newer.

```powershell
npm install
npm run mock
```

Open `http://localhost:3000`. Mock mode requires no AWS account and is the
recommended workshop/demo setup.

### Run with Amazon Bedrock

```powershell
$env:AWS_REGION = "us-east-1"
$env:AWS_ACCESS_KEY_ID = "..."
$env:AWS_SECRET_ACCESS_KEY = "..."
npm start
```

The chosen AWS account and region need model access for Claude and IAM permission
for `bedrock:InvokeModel`. Check the active mode at
`http://localhost:3000/api/status`.

| Variable | Default | Purpose |
|---|---|---|
| `AWS_REGION` | `us-east-1` | Bedrock region |
| `BEDROCK_MODEL_ID` | `anthropic.claude-3-haiku-20240307-v1:0` | Model to invoke |
| `USE_MOCK` | unset | Set to `1` to force mock replies |
| `PORT` | `3000` | Server port |

### Personalisation

For a quick demo, guest age and interest can be supplied in the URL:

```text
http://localhost:3000/?age=kid&interest=big%20cats
```

Supported age values are `kid`, `family`, `teen`, and `adult`.

## Demo walkthrough

1. Enter any login details and select **Start exploring**.
2. Select **Walk**, then choose a Mandai park.
3. Confirm the map stays inside the selected park even when zooming out.
4. Select **Demo Walk** if you are not physically at Mandai.
5. The first nearby animal encounter opens automatically.
6. Select **Discover**, then demonstrate the AI fact, quiz, and chat tabs.
7. Select the camera score in the map header to open that park's journal.

GPS works on `localhost`; phone testing normally requires HTTPS. Demo Walk is
provided for indoor presentations and development.

## Files

- `index.html` — login, avatar home, park selection, map, encounters, and modals
- `styles.css` — mobile interface and map/AI component styling
- `animals.js` — park boundaries, exhibit coordinates, and animal data
- `app.js` — navigation, bounded maps, GPS proximity, demo walk, journal, and AI UI
- `server.js` — Express server and Amazon Bedrock proxy
- `package.json` — dependencies and run scripts

## Possible next steps

- Replace approximate coordinates and rectangular bounds with official park GIS data
- Add actual guest authentication and editable avatars
- Use camera recognition to confirm the real animal sighting
- Add daily quests, badges, family leaderboards, and multilingual support
- Add streaming chat responses and text-to-speech animal voices
