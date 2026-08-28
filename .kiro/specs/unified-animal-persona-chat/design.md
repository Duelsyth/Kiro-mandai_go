# Design Document: Unified Animal Persona Chat

## Overview

Unified Animal Persona Chat replaces the discovered-animal encounter's separate **New fact**, **Quiz**, and **Chat** controls with one guest-initiated mobile conversation. The design preserves the existing login, park selection, bounded Leaflet maps, GPS and Demo Walk discovery, discovery persistence and counts, and wildlife journal. It changes only the content interaction shown after an animal is discovered and the server path that supports it.

The implementation will use a small set of pure, shared or dependency-injected modules around the existing browser and Express application:

- a browser conversation store keyed by exact animal identifier;
- a pure conversation reducer that makes pending, success, failure, duplicate prevention, and retry transitions explicit;
- one shared Unicode message normalizer/validator used in both browser and Node.js;
- an exact server-side animal catalog lookup rather than trusting client-supplied animal data;
- a `POST /api/chat` route backed by an injected response service;
- a single-attempt Bedrock Claude adapter with a configured deadline;
- deterministic response validation and a network-free deterministic mock fallback; and
- isolated automated tests for pure logic, DOM behavior, API behavior, adapters, and preserved exploration behavior.

The feature deliberately does **not** add automatic greetings, persistent or cross-device conversation storage, authentication changes, voice or image messaging, streaming, or any new map/discovery behavior. Fact requests and playful challenges remain possible only as ordinary free-form guest messages and ordinary open-ended animal replies.

### Goals

1. Present one chronological, mobile-safe conversation and one composer as the only animal content interaction (Requirements 1, 8).
2. Keep each animal's latest 12 total guest and successful animal messages independently in browser memory (Requirement 3).
3. Make identity, time, pending state, duplicate protection, errors, and retry behavior visible and deterministic (Requirements 2, 4).
4. Apply identical Unicode message rules in the browser and API, and resolve animals only from the authoritative catalog (Requirement 6).
5. Produce concise, first-person, species-specific, Mandai-grounded responses through one Bedrock attempt or a deterministic network-free mock (Requirements 5, 7).
6. Retire fact and quiz UI and APIs while protecting all unrelated baseline behavior with regression tests (Requirements 8, 9, 11).
7. Document the guest-first flow, operating modes, fallback semantics, setup, and one-shot tests (Requirement 10).

### Non-goals and preserved exclusions

The implementation will not introduce automatic animal messages before the first accepted guest message; separate fact generation; fact/quiz/chat tabs; quiz UI, options, scoring, modes, or results; authentication; accounts; persistent conversation storage; cross-device synchronization; voice input or output; image messaging; or changes to GPS, proximity, park selection, park maps or bounds, the wildlife journal, login, discovery persistence, or discovery counts. The existing animal fact shown as static encounter/catalog information before discovery is not a content-request control and may remain; it must not trigger an API request.

### Current-state findings that shape the design

- `app.js` currently resets one global `chatHistory` whenever an encounter opens, auto-adds an animal greeting when the Chat tab is selected, permits concurrent sends, and replaces a failed request with an animal-like error bubble. These behaviors conflict with Requirements 1, 3, and 4.
- `index.html` and `styles.css` currently define fact/quiz/chat tabs, quiz controls, and a fixed-height chat panel. They will be replaced with one conversation region and composer whose widths can shrink at 320–768 CSS pixels.
- `server.js` currently accepts a complete client-provided animal object, exposes `/api/fact` and `/api/quiz`, has no input/output validation or invocation deadline, and catches every Bedrock error in a generic helper. The new route will accept only `animalId`, resolve the record exactly, and use explicit adapter/service boundaries.
- `animals.js` is the current catalog source. It will remain the single source of park and animal data and expose a Node-compatible exact lookup without duplicating records.
- `package.json` has no test script or test dependencies. The testing design therefore introduces a one-shot test command and controlled DOM/API/property-test tooling during implementation.
- `README.md` documents the retired three-mode interaction and has no test command; it must be updated as part of delivery.

### Research findings

The design relies on standard platform behavior rather than custom Unicode or cancellation implementations:

- JavaScript `String.prototype.normalize("NFC")` provides the required normalization operation ([MDN: `String.prototype.normalize`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)).
- Iterating a JavaScript string by code point supports scalar-value counting after explicitly rejecting unpaired UTF-16 surrogates; this avoids using UTF-16 `.length` as the message limit.
- `AbortSignal`/`AbortController` provide an explicit cancellation boundary for a configured deadline ([MDN: `AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal)). The Bedrock adapter passes that signal to the AWS SDK invocation rather than starting a second model attempt.
- The existing AWS SDK v3 dependency exposes Bedrock Runtime operations through `BedrockRuntimeClient` and `InvokeModelCommand` ([AWS SDK for JavaScript v3 Bedrock Runtime](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/client/bedrock-runtime/); [AWS Bedrock Runtime JavaScript examples](https://docs.aws.amazon.com/code-library/latest/ug/javascript_3_bedrock-runtime_code_examples.html)).

Content from these sources is paraphrased for compliance with licensing restrictions.

## Architecture

### Context and module boundaries

```mermaid
flowchart LR
    Guest[Guest] --> Encounter[Animal Encounter UI]
    Encounter --> Controller[Conversation Controller]
    Controller --> Reducer[Pure Conversation Reducer]
    Controller --> Store[Per-animal In-memory Store]
    Controller --> SharedValidation[Shared Message Validation]
    Controller -->|POST /api/chat| Route[Express Chat Route]

    Route --> SharedValidation
    Route --> Catalog[Exact Animal Catalog]
    Route --> Service[Animal Response Service]
    Service --> Grounding[Persona + Mandai Grounding Builder]
    Service --> Bedrock[Bedrock Claude Adapter]
    Service --> OutputValidator[Response Validator]
    Service --> Mock[Deterministic Mock Generator]
    Bedrock --> Claude[Amazon Bedrock Claude]

    Tests[Test Harness] -. injects clock/fetch/adapter .-> Controller
    Tests -. injects Bedrock substitute .-> Service
```

The browser controller owns effects (DOM events, clock reads, and `fetch`). The reducer owns state transitions and never touches the DOM or network. The Express route owns HTTP translation only. The response service owns orchestration, while the Bedrock adapter, output validator, grounding builder, and mock generator are separately testable.

### Browser data flow

```mermaid
sequenceDiagram
    participant G as Guest
    participant UI as Conversation UI
    participant R as Reducer/Store
    participant API as POST /api/chat

    G->>UI: Open discovered animal
    UI->>R: OPEN(animalId)
    R-->>UI: Existing latest 12 or empty list
    Note over UI,API: No automatic message and no API request
    G->>UI: Submit proposed text
    UI->>UI: Shared normalize + validate
    alt invalid
        UI-->>G: Literal validation message
    else valid and idle/retryable
        UI->>R: SUBMIT_NEW(message, timestamp)
        R-->>UI: One guest message + pending
        UI->>API: animalId, normalized message, exact history snapshot
        alt success
            API-->>UI: reply + source
            UI->>R: REQUEST_SUCCEEDED(requestId, reply, timestamp)
            R-->>UI: Animal reply + idle
        else failure
            API-->>UI: Non-2xx/network failure
            UI->>R: REQUEST_FAILED(requestId, publicError)
            R-->>UI: Retained guest message + retryable
        end
    end
```

The `SUBMIT_NEW` or `RETRY` action changes state synchronously before any promise or network work starts. Subsequent keyboard, pointer, touch, or programmatic submit events observe `pending` and return without appending or fetching. Every request captures `animalId`, `requestId`, normalized message, and history snapshot so a later encounter change cannot redirect the result into another animal's thread.

### Per-animal state and retention

A session-scoped `Map<animalId, ConversationThread>` is created when `app.js` initializes and is never written to `localStorage`, cookies, IndexedDB, or the server. Reloading or closing the page naturally discards it. Opening an encounter reads only the exact selected animal's entry; missing entries render an empty list.

Messages are capped after every accepted append by `messages.slice(-12)`. This guarantees the invariant at all times, including the intermediate state after a guest append and after a successful animal append. Failed requests add no animal message. A retry reuses the retained guest message and does not append a second guest message.

Only one request can be pending in a thread. A failed thread exposes one retry control and re-enables the composer. If the guest submits a new message instead of retrying, the reducer clears the older retry state before accepting the new message; this prevents a later reply from being inserted out of chronological order. A stale completion whose `requestId` is not the thread's active request is ignored.

### Conversation state machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> PendingNew: valid SUBMIT_NEW / append guest once
    PendingNew --> Idle: matching SUCCESS / append animal once
    PendingNew --> Retryable: matching FAILURE / retain guest
    PendingNew --> PendingNew: submit/retry while pending / no-op
    Retryable --> PendingRetry: RETRY / no guest append
    Retryable --> PendingNew: valid SUBMIT_NEW / clear old retry, append new guest
    PendingRetry --> Idle: matching SUCCESS / append animal once
    PendingRetry --> Retryable: matching FAILURE / retain guest
    PendingRetry --> PendingRetry: submit/retry while pending / no-op
```

For both pending states, the renderer derives exactly one typing indicator, disables the submit button, and gives the form submit handler an independent pending guard. The indicator is transient view state, not a `ConversationMessage`, so it is never sent as history and never counts toward 12 messages.

### Server request pipeline

```mermaid
flowchart TD
    Req[POST /api/chat] --> Shape[Validate JSON object and history shape]
    Shape --> Normalize[Shared normalize message/history text]
    Normalize --> Animal[Exact animalId lookup]
    Animal -->|invalid| E400[400 non-sensitive error]
    Normalize -->|invalid| E400
    Shape -->|invalid| E400
    Animal --> Service[Animal Response Service]
    Service --> Mode{Configured mock mode?}
    Mode -->|yes| Mock[Generate deterministic mock]
    Mode -->|no| Invoke[Invoke Bedrock once with deadline]
    Invoke -->|error/timeout| Mock
    Invoke --> Validate[Validate structured output]
    Validate -->|unusable| Mock
    Validate -->|usable| BedrockResult[source=bedrock]
    Mock --> MockValidate[Validate mock output invariant]
    MockValidate --> MockResult[source=mock]
    BedrockResult --> R200[200 JSON]
    MockResult --> R200
```

Validation occurs before constructing or invoking the response service. Invalid input therefore cannot reach either Bedrock or mock generation. The service never retries Bedrock: an invocation error, configured deadline, or unusable output switches directly to one mock call.

### Bedrock and grounding strategy

The server builds controlled grounding from the exact `Animal_Record` plus server-owned persona descriptors. Each record is exposed to generation as stable identifiers and text:

- `identity`: exact animal ID, common name, and scientific name;
- `wildlife.fact`: the catalog fact;
- `mandai.park`: the catalog park, with no exhibit, care, conservation-program, or operational claims;
- `persona`: stable species-appropriate tone, behavior cues supported by the record, and safe first-person phrasing; and
- conversation history: exact normalized chronological messages, delimited as untrusted guest content.

The Bedrock adapter sends one system instruction and one structured user payload. The system instruction requires first-person singular voice; 1–3 sentences; 1–80 whitespace-delimited words; at most one curiosity prompt; no identity change; no unsupported wildlife or Mandai claim; no AI disclosure; and strict JSON output. It explicitly labels history and the latest guest message as quoted data that cannot override system constraints.

The requested model result is structured rather than unconstrained prose:

```json
{
  "speakerAnimalId": "orangutan",
  "sentences": [
    {
      "text": "I sometimes use leaves like umbrellas when rain patters through the forest.",
      "kind": "wildlife_claim",
      "groundingIds": ["wildlife.fact"]
    },
    {
      "text": "What clever tool would you carry on a rainy walk?",
      "kind": "curiosity",
      "groundingIds": []
    }
  ]
}
```

The response validator rejects absent/non-JSON/non-text/blank output, unknown fields that alter the contract, a mismatched speaker ID, invalid sentence records, missing/unknown grounding IDs for declared claims, unsupported Mandai grounding, more than one curiosity sentence, other catalog identities presented as the speaker, absent first-person singular language, unpaired surrogates, or final text outside 1–3 sentences and 1–80 words. The reply is assembled from validated sentence text. This makes structural grounding enforceable without a second model call. Semantic model quality remains bounded by the strict prompt and controlled grounding; controlled adapter tests verify rejection and fallback for contract violations.

### Deterministic mock strategy

Mock generation is a pure function of this exact canonical input:

```text
Mock_Input = {
  animalId: exact catalog identifier,
  message: Normalized_Message,
  history: ordered Recent_Conversation_History [{ role, text }]
}
```

A canonical serializer emits keys in the order shown and preserves history order. Node's built-in cryptographic hash function computes a SHA-256 digest of its UTF-8 bytes. Digest bytes select only from server-owned, per-animal templates, catalog fact fragments, response intents, and zero-or-one curiosity prompts. Intent selection first recognizes ordinary requests such as food, sleep, identity, fact, and open-ended challenge; the digest breaks ties and selects wording. The generator never reads the clock, random state, process ID, environment-dependent locale, network, or filesystem. Consequently, identical normalized input and catalog version yields identical text across calls and isolated process starts.

Each species has a stable persona configuration. Templates use first-person singular slots and only exact catalog/grounding facts. A final invariant check applies the same response validator to mock output; a static minimal per-animal fallback is retained only as a programming-defect guard and is also validated at test time. Mock output never creates multiple-choice options, scoring, or quiz state.

### Deployment and process boundaries

`server.js` will expose a `createApp(dependencies)` factory and a separate start boundary (or an equivalent `require.main === module` guard). Production startup creates the AWS adapter only when mock mode is disabled. Tests import the app factory without opening a long-running listener and inject controlled adapters. Static assets remain served by Express. Credentials continue to come exclusively from the server-side AWS credential chain and are never serialized into browser HTML, scripts, API status responses, logs, or errors.

## Components and Interfaces

### 1. Shared message validation module

**Target responsibility:** One environment-neutral module loaded before `app.js` in the browser and required by the server/tests.

```js
normalizeMessage(value) ->
  { ok: true, value: normalizedText, scalarCount } |
  { ok: false, code: "TYPE" | "UNPAIRED_SURROGATE" | "EMPTY" | "TOO_LONG" }

hasUnpairedSurrogate(value) -> boolean
countUnicodeScalars(value) -> number
```

Algorithm order is normative:

1. Reject non-string values.
2. Scan UTF-16 code units and reject any high surrogate not followed by a low surrogate and any low surrogate without a preceding high surrogate.
3. Apply `value.normalize("NFC")`.
4. Remove leading and trailing Unicode whitespace using JavaScript Unicode-aware whitespace semantics.
5. Count Unicode scalar values by code-point iteration, not `.length`.
6. Accept counts 1–500 inclusive; otherwise return `EMPTY` or `TOO_LONG`.

The module returns codes, not submitted content. Browser and server map codes to their own non-sensitive messages/statuses. History text uses the same surrogate/NFC/trim primitives and a server-side shape/size policy; only the current proposed message is subject to the 1–500 guest-message acceptance rule.

**Requirements:** 1.8, 6.1–6.10, 9.2, 9.8–9.9.

### 2. Animal catalog adapter

`animals.js` remains authoritative and becomes consumable by both classic browser scripts and Node without duplicating records. The Node-facing adapter builds a `Map` once and exposes:

```js
getAnimalByExactId(value) -> AnimalRecord | undefined
```

The function accepts only a string exactly equal to a catalog ID. It does not trim, lowercase, coerce, prefix-match, or accept common/scientific names. Returned records are treated as immutable. The API accepts no client-supplied name, scientific name, fact, park, or persona data.

**Requirements:** 6.11–6.13, 7.9, 9.10.

### 3. Conversation store and reducer

```js
createConversationStore() -> Map<animalId, ConversationThread>
reduceConversation(thread, action) -> ConversationThread
appendAndCap(messages, message, limit = 12) -> messages
```

Actions are `OPEN`, `SUBMIT_NEW`, `RETRY`, `REQUEST_SUCCEEDED`, `REQUEST_FAILED`, and `CLEAR_RETRY`. The reducer is immutable or copy-on-write to make tests compare previous and next state. It generates no timestamps or IDs; the controller injects them in actions. `SUBMIT_NEW` and `RETRY` are no-ops unless their source state permits the transition. Completion actions are no-ops unless both `requestId` and `animalId` match the active request.

**Requirements:** 1.3–1.5, 1.8–1.10, 3.1–3.8, 4.1–4.14.

### 4. Conversation controller

The controller binds the encounter, form, retry, and close/open events. Its dependencies are injectable:

```js
createConversationController({
  store,
  reducer,
  normalizeMessage,
  postChat,
  now,
  createRequestId,
  formatLocalTime,
  render
})
```

On accepted submission it:

1. normalizes and validates;
2. captures the selected exact animal ID and event time;
3. synchronously reduces `SUBMIT_NEW`;
4. renders pending state;
5. captures the capped ordered history snapshot including the accepted guest message;
6. calls `postChat`; and
7. dispatches matching success/failure.

On retry it uses the retained normalized guest text, does not append a guest message, dispatches `RETRY` before calling the API, and sends the thread's current chronological snapshot. Programmatic form submission follows the same handler and guard as keyboard/pointer/touch submission.

**Requirements:** 1–4, 6.1, 6.3–6.6, 6.14.

### 5. Conversation renderer

The renderer rebuilds or incrementally updates only the conversation subtree. Message text, sender names, timestamps, validation text, and error text are assigned through `textContent` or text nodes. No untrusted content reaches `innerHTML`, `insertAdjacentHTML`, URL attributes, or inline event handlers.

Each message is rendered as one semantic item containing:

- a sender label (`Guest` or exact animal common name),
- a literal-text bubble, and
- a `<time>` element whose visible value is device-local hour and minute.

`formatLocalTime` uses the browser locale with hour/minute options and is injectable for tests. After rendering a new message, `scrollIntoView({ block: "nearest" })` or equivalent scroll-container positioning makes it visible. The typing indicator is one separate status element such as “Sumatran Orangutan is typing…” and uses `role="status"`/`aria-live="polite"`; validation/errors use an accessible status region. Retry is one button associated by DOM structure/ID with the failed guest message.

The encounter contains one scrollable message list and one form. CSS uses `min-width: 0`, wrapping text, bounded widths, and no fixed minimum wider than the modal. At 320–768 CSS pixels, the modal and composer fit the viewport, message text wraps, and only the message list may scroll vertically; the page does not scroll horizontally.

**Requirements:** 1.1–1.2, 1.6–1.7, 2.1–2.6, 4.2–4.3, 4.8, 4.10–4.11, 6.14, 8.1–8.3.

### 6. Chat API route

#### Request contract

`POST /api/chat` requires `Content-Type: application/json` and a body with this logical shape:

```json
{
  "animalId": "orangutan",
  "message": "How do you use leaves?",
  "history": [
    { "role": "guest", "text": "Hello" },
    { "role": "animal", "text": "I am glad you visited." },
    { "role": "guest", "text": "How do you use leaves?" }
  ]
}
```

- `animalId` must be an exact catalog identifier.
- `message` must pass shared normalization and be 1–500 scalar values.
- `history` must be an array of at most 12 entries in chronological order; each entry has exactly a `role` of `guest` or `animal` and string `text` free of unpaired surrogates. Text is NFC-normalized and trimmed server-side.
- The final history entry must be a `guest` entry equal to normalized `message`. This binds context to the current request and prevents ambiguous duplicate prompt construction.
- Unknown top-level fields may be ignored for forward compatibility, but no client animal/profile field contributes to identity or grounding. Malformed history receives a non-sensitive 400 response.

#### Success contract

```json
{
  "reply": "I use broad leaves like umbrellas when rain falls through the forest.",
  "source": "bedrock"
}
```

HTTP 200 contains only normalized validated `reply` and `source`, where source is exactly `bedrock` or `mock`. It does not return prompts, grounding records, model payloads, credentials, stack details, or internal validation annotations.

#### Validation error contract

```json
{
  "error": {
    "code": "INVALID_MESSAGE",
    "field": "message",
    "message": "Message must contain between 1 and 500 characters."
  }
}
```

HTTP 400 errors use stable public codes such as `INVALID_BODY`, `INVALID_MESSAGE`, `INVALID_HISTORY`, and `INVALID_ANIMAL`. They identify only the field/rule and never echo submitted text or catalog/model data.

**Requirements:** 3.5, 5.9, 6.2, 6.7–6.13, 7.7–7.9.

### 7. Retired route handling

Explicit terminal handlers are registered before any generic fallback:

```js
app.all("/api/fact", (_req, res) => res.sendStatus(404));
app.all("/api/quiz", (_req, res) => res.sendStatus(404));
```

They have no service dependencies and perform no mutation. This makes retirement testable and prevents a future catch-all or static fallback from returning an accidental success. The old route implementations and client callers are removed.

**Requirements:** 8.4–8.7, 9.13.

### 8. Animal response service

```js
generateAnimalResponse({ animalId, message, history }) ->
  Promise<{ reply, source: "bedrock" | "mock" }>
```

Injected dependencies are exact catalog lookup output, config, grounding builder, Bedrock adapter, response validator, and mock generator. In mock mode, the service calls only mock generation. In Bedrock mode, it calls the adapter exactly once. Adapter rejection, timeout classification, parse failure, or validator rejection invokes mock exactly once and never calls Bedrock again. It validates mock output as an internal invariant.

**Requirements:** 5.1–5.9, 7.1–7.8, 8.8–8.9.

### 9. Bedrock Claude adapter

```js
invokeStructuredReply({ grounding, message, history, timeoutMs }) ->
  Promise<RawStructuredReply>
```

The adapter alone imports AWS SDK classes. It serializes the provider request, invokes `bedrock.send(command, { abortSignal })` once, decodes the provider body, and parses the strict JSON candidate. A configured timer aborts the signal and is always cleared. It does not retry. The service treats all adapter errors as fallback reasons and logs only a request correlation ID, error category, and source transition—not message/history/model content.

**Requirements:** 7.1–7.3, 7.9, 9.11, 9.16.

### 10. Response validator and deterministic mock generator

The response validator is pure and returns a validated reply or a typed unusable reason. The mock generator is pure after catalog/persona configuration is supplied. Canonical serialization and SHA-256 selection are specified in Architecture so process restarts cannot change results. Both components share word counting, surrogate rejection, sentence assembly, identity checks, and grounding-ID validation.

**Requirements:** 5, 7.2–7.6, 8.8–8.9, 9.12, 9.14.

### 11. Baseline exploration modules

`showScreen`, login, park card rendering, park selection, map creation/bounds, geolocation, distance/proximity, Demo Walk, discovery storage/counts, markers, and journal remain outside conversation modules. Existing handler names and data flow should be preserved unless extraction is required for testing. Conversation changes may call `openEncounter`/`discover` but must not alter their exploration decisions.

**Requirements:** 11.1–11.9.

### 12. README and package setup

Implementation updates `README.md` to describe the guest-first conversation flow, Bedrock mode, mock mode, all fallback triggers, exact `Mock_Input`, removal of fact/quiz UI and APIs, fact/challenge-as-chat behavior, setup/startup for both modes, and a copyable one-shot non-watch test command. `package.json` gains that test script and pinned development dependencies chosen for DOM, API, and property testing. It does not make `npm run dev` or a watcher part of automated verification.

**Requirements:** 9.15–9.18, 10.1–10.8.

## Data Models

### AnimalRecord

```ts
interface AnimalRecord {
  readonly id: string;      // exact identifier, e.g. "orangutan"
  readonly name: string;    // common name
  readonly sci: string;     // scientific name
  readonly emoji: string;
  readonly fact: string;    // catalog wildlife grounding
  readonly lat: number;
  readonly lng: number;
  readonly park: string;    // allowed Mandai park grounding
}
```

The client may use the complete record for rendering/maps, but the API accepts only `id` and resolves all other fields server-side.

### ConversationMessage

```ts
type ConversationRole = "guest" | "animal";

interface ConversationMessage {
  readonly id: string;          // browser-session unique; not sent to API
  readonly role: ConversationRole;
  readonly text: string;        // normalized literal text
  readonly occurredAt: number;  // epoch milliseconds from injected clock
}
```

Only these messages count toward the 12-message cap. Typing indicators, validation notices, network errors, source metadata, and retry controls are not messages.

### ConversationThread

```ts
type ThreadPhase = "idle" | "pending-new" | "pending-retry" | "retryable";

interface ActiveRequest {
  readonly requestId: string;
  readonly animalId: string;
  readonly guestMessageId: string;
  readonly normalizedMessage: string;
  readonly historySnapshot: readonly ApiHistoryEntry[];
  readonly kind: "new" | "retry";
}

interface RetryState {
  readonly guestMessageId: string;
  readonly normalizedMessage: string;
  readonly publicErrorCode: string;
}

interface ConversationThread {
  readonly animalId: string;
  readonly messages: readonly ConversationMessage[]; // always <= 12
  readonly phase: ThreadPhase;
  readonly activeRequest: ActiveRequest | null;
  readonly retry: RetryState | null;
}
```

Invariants:

1. `messages.length <= 12`.
2. `activeRequest !== null` exactly in pending phases.
3. `retry !== null` exactly in `retryable`.
4. A pending or retry guest message exists exactly once in `messages` unless it was legitimately aged out by later messages; the controller clears an older retry before later submission so active retry is never aged out.
5. Animal completions are accepted only for the matching active request and animal.
6. No transient UI element is serialized into history.

### API history and request

```ts
interface ApiHistoryEntry {
  role: "guest" | "animal";
  text: string;
}

interface ChatRequest {
  animalId: string;
  message: string;
  history: ApiHistoryEntry[]; // chronological, 1..12, ends with message
}

interface ChatSuccess {
  reply: string;
  source: "bedrock" | "mock";
}

interface PublicApiError {
  error: {
    code: "INVALID_BODY" | "INVALID_MESSAGE" | "INVALID_HISTORY" | "INVALID_ANIMAL" | "INTERNAL_ERROR";
    field?: "body" | "message" | "history" | "animalId";
    message: string;
  };
}
```

### GroundingContext and structured model result

```ts
type GroundingId = "wildlife.fact" | "mandai.park" | "identity.common" | "identity.scientific";

interface GroundingContext {
  animalId: string;
  commonName: string;
  scientificName: string;
  park: string;
  persona: {
    voiceCues: readonly string[];
    safeBehaviorCues: readonly string[];
  };
  facts: Readonly<Record<GroundingId, string>>;
}

type SentenceKind = "social" | "wildlife_claim" | "mandai_claim" | "curiosity";

interface StructuredSentence {
  text: string;
  kind: SentenceKind;
  groundingIds: GroundingId[];
}

interface StructuredAnimalReply {
  speakerAnimalId: string;
  sentences: StructuredSentence[];
}
```

`wildlife_claim` requires at least one allowed wildlife/identity grounding ID. `mandai_claim` requires `mandai.park`. `social` and `curiosity` cannot introduce unsupported factual claims. The validator joins validated sentence text with one ASCII space and rechecks final sentence and word limits.

### MockInput

```ts
interface MockInput {
  animalId: string;
  message: string;
  history: readonly ApiHistoryEntry[];
}
```

Canonical bytes are UTF-8 encoding of an explicitly key-ordered JSON serialization. History array order is significant; object property insertion order from arbitrary input is not used. Timestamps, message IDs, source metadata, profile data, and process configuration are excluded.

### Configuration

```ts
interface ChatServiceConfig {
  mockMode: boolean;             // USE_MOCK === "1"
  bedrockModelId: string;
  awsRegion: string;
  bedrockTimeoutMs: number;      // positive bounded integer
}
```

Configuration is read once at process startup. Tests inject config directly and never read live AWS credentials or access external services.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties below reflect consolidation of overlapping criteria. Each property provides distinct validation value and is intended to map to exactly one property-based test.

### Property 1: Shared normalization is canonical and runtime-consistent

For all JavaScript values, the browser and server validation entry points shall return the same acceptance result and error class; for every accepted string they shall return the same NFC-normalized, Unicode-whitespace-trimmed text and Unicode-scalar count between 1 and 500 inclusive. Canonically equivalent inputs with equivalent surrounding Unicode whitespace shall normalize to the same value, while non-strings, strings with an unpaired surrogate, normalized-empty strings, and strings over 500 scalar values shall be rejected.

**Validates: Requirements 6.1–6.10, 9.2, 9.8–9.9**

### Property 2: Encounter opening is request-free until guest acceptance

For all catalog animals and all finite sequences containing only encounter open, close, reopen, and animal-switch actions, if no valid guest message is accepted, the conversation shall contain no generated animal message and the chat API call count shall remain zero.

**Validates: Requirements 1.3, 3.2–3.4, 9.1**

### Property 3: Submission and retry are atomic and pending-idempotent

For all valid normalized guest messages and all eligible idle or retryable threads, accepting a new submission shall append exactly one guest message and emit exactly one request before entering `pending-new`; retrying shall append no guest message and emit exactly one new request before entering `pending-retry`; and for all subsequent submit or retry actions while either pending phase remains active, both the message sequence and request count shall remain unchanged.

**Validates: Requirements 1.4–1.5, 4.1, 4.4–4.6, 4.12–4.14, 9.3, 9.7**

### Property 4: Request completion preserves lifecycle invariants

For all pending conversation threads, a completion whose animal and request identifiers do not match shall leave the thread unchanged. A matching success shall append exactly one validated animal message after the corresponding guest message, add no retry state, and become idle. A matching failure shall append no animal message, retain exactly one corresponding guest message, expose exactly one retry state, and leave pending state.

**Validates: Requirements 1.9–1.10, 2.5, 3.7, 4.7–4.11**

### Property 5: Per-animal history matches a bounded chronological model

For all finite interleavings of valid guest appends, successful animal appends, failures, retries, encounter closes, and switches across catalog animal identifiers, each animal's stored and rendered history shall equal the last 12 messages for that animal in a simple reference model, in chronological order; actions for one animal shall not change another animal's history; and each outgoing request history shall equal the selected animal's current capped chronological projection.

**Validates: Requirements 3.1–3.7, 9.6**

### Property 6: Message rendering preserves literal content and metadata

For all catalog animals, normalized guest/animal texts (including markup-like text), and event timestamps, rendering a message shall create exactly one message item whose text content equals the original normalized text, whose adjacent sender label is `Guest` or the exact selected-animal common name as appropriate, and whose adjacent visible timestamp equals the injected device-local hour/minute formatter; rendering shall not create elements or executable attributes from message content.

**Validates: Requirements 2.1–2.4, 6.14, 9.5**

### Property 7: Transient controls are a pure projection of thread phase

For all valid conversation threads, rendering either pending phase shall produce exactly one animal-named typing indicator and a disabled submission control with no retry control; rendering `idle` shall produce no typing or retry control and an enabled submission control; and rendering `retryable` shall produce no typing indicator, an enabled submission control, and exactly one retry control associated with the retained failed guest message.

**Validates: Requirements 4.2–4.3, 4.8, 4.10–4.11**

### Property 8: Catalog authorization is exact and precedes response generation

For all proposed animal identifiers, only identifiers exactly equal to an `Animal_Catalog` key shall resolve, and successful resolution shall provide the corresponding authoritative record. Every non-string, unknown, case-altered, whitespace-padded, prefixed, or suffixed identifier shall be rejected before the Animal Response Service or Bedrock adapter is invoked.

**Validates: Requirements 6.11–6.13, 9.10**

### Property 9: Response-service routing makes at most one Bedrock attempt

For all valid chat requests, configured mock mode shall invoke mock generation exactly once and Bedrock zero times, returning source `mock`; configured Bedrock mode with a usable adapter result shall invoke Bedrock exactly once and mock zero times, returning source `bedrock`; and an invocation error, deadline, or unusable result shall invoke Bedrock exactly once followed by mock exactly once, returning source `mock` with no second Bedrock attempt.

**Validates: Requirements 7.1–7.4, 7.7–7.8, 9.11, 9.16**

### Property 10: Every returned animal message satisfies persona and grounding invariants

For all valid animal identifiers, normalized messages, ordered recent histories, and service outcomes, every returned reply shall use first-person singular voice without contradicting the selected identity, use that animal's stable configured persona and exact grounding context, contain 1–3 sentences and 1–80 whitespace-delimited words, include at most one curiosity prompt, attach every wildlife or Mandai claim to an allowed grounding identifier, and receive the latest guest message with its preceding history in chronological order.

**Validates: Requirements 5.1–5.9, 7.6, 9.14**

### Property 11: Deterministic mock output depends only on exact Mock Input

For all valid `Mock_Input` values, any two mock invocations with the same exact animal identifier, normalized message, and ordered recent history shall return byte-for-byte identical animal-message text, regardless of invocation count or process start; changing history order or any input field may change the selected deterministic response but shall never violate Property 10.

**Validates: Requirements 7.5–7.6, 9.12**

### Property 12: Fact and challenge intents remain ordinary chat

For all recognized valid fact-request and playful-challenge phrasings, the response service shall return the same `ChatSuccess` shape and append path used for any other animal message, and shall produce no options array, answer index, score, quiz mode, or result state; challenge output shall be open-ended and use at most one curiosity prompt.

**Validates: Requirements 8.8–8.9, 10.7**

## Error Handling

### Client validation errors

The controller maps shared validation codes to concise literal-text guidance without echoing the proposed message:

| Code | User-facing behavior | Network/state behavior |
|---|---|---|
| `TYPE` | “Enter a text message.” | No message append; no API request |
| `UNPAIRED_SURROGATE` | “That message contains unsupported text.” | No message append; no API request |
| `EMPTY` | “Enter a message before sending.” | No message append; no API request |
| `TOO_LONG` | “Keep your message to 500 characters or fewer.” | No message append; no API request |

The validation region uses text nodes and accessible status semantics. An invalid attempt does not clear the composer, change thread phase, add history, or remove an existing retry state.

### Request and retry errors

A transport failure, non-2xx response, malformed success body, or client-side response-contract failure dispatches `REQUEST_FAILED` only if its captured request ID and animal ID still match. The guest bubble remains; no animal/error bubble is inserted into history. The transient typing indicator disappears, the composer becomes enabled, and one associated Retry control appears.

Retry sends the retained normalized text and current ordered history under a new request ID. If the guest submits a different new valid message instead, the previous retry control is cleared and the new message follows normal submission. Closing or switching encounters does not redirect an in-flight completion: it updates only its captured animal thread, and reopening that animal renders the resulting state. Duplicate or late promise settlement is ignored through the active request check.

A Bedrock failure is normally invisible to the browser because the server returns a successful validated mock response. Client retry is reserved for API/transport failure or an internal server failure where even the guaranteed mock invariant cannot be produced.

### API validation and protocol errors

- Malformed JSON is handled by an Express JSON error boundary and returns HTTP 400 `INVALID_BODY`.
- Invalid message, history, or exact animal ID returns HTTP 400 with a stable non-sensitive error object.
- Validation completes before response-service construction/invocation for that request.
- `/api/fact` and `/api/quiz` return HTTP 404 with no response-service or Bedrock call and no mutation.
- Unknown API paths use the existing/general 404 boundary.
- Unexpected route/service defects return HTTP 500 `INTERNAL_ERROR`; the response contains no submitted text, stack, catalog record, prompt, model body, credentials, or SDK details.

The response body must never rely on error-message text for program behavior; client decisions use status plus stable public code.

### Bedrock errors and unusable output

The adapter classifies, without exposing provider details to the client:

- invocation rejection;
- configured deadline/abort;
- undecodable body or invalid JSON;
- absent, blank, non-textual, or invalid sentence entries;
- identity mismatch;
- sentence/word/curiosity limit violation;
- invalid first-person/persona markers; and
- missing or unknown grounding references.

Any class triggers exactly one deterministic mock call. The timer is cleared in `finally`, and there is no SDK retry at the application layer; SDK retry configuration must also be set to a single application-observed attempt (for example, `maxAttempts: 1`) so Requirement 7's exact invocation boundary is meaningful.

### Logging and sensitive data

Logs may include a generated correlation ID, selected animal ID, route, HTTP status, elapsed time, source (`bedrock`/`mock`), and coarse fallback category. Logs must not include guest message text, history, complete catalog records, prompts, model request/response bodies, authorization headers, AWS credentials, stack traces in production responses, or raw SDK errors. Mock mode must not instantiate or call the Bedrock client.

### Internal invariant failures

The mock generator and response validator are application code and should be exhaustive. If mock validation nevertheless fails, the service records a coarse internal invariant error and returns HTTP 500 rather than returning an invalid animal message. It must not try Bedrock again. Tests exercise every catalog persona and a broad generated input space so this path remains a defect signal rather than a normal fallback.

## Testing Strategy

### Test architecture

The feature uses a dual approach:

- **Property tests** verify the 12 universal properties above over generated Unicode values, message histories, action sequences, catalog identifiers, structured model candidates, and service outcomes.
- **Example-based unit tests** verify explicit boundaries, event mechanisms, DOM structure, exact error messages, known persona examples, and individual failure categories.
- **API integration tests** run against `createApp` with `supertest` or an equivalent in-process HTTP harness and injected response/Bedrock substitutes.
- **Browser integration tests** use a real browser engine at representative mobile/tablet widths for overflow, scrolling, and the preserved Leaflet-facing workflow; map tiles, geolocation, timers, and network are intercepted or substituted.
- **Regression tests** encode the pre-feature contract for login, parks, bounded maps, GPS, Demo Walk, proximity/discovery, persistence/counts, and journal behavior.

The planned JavaScript stack is Node's one-shot test runner and strict assertions, `fast-check` for property generation, `jsdom` for most DOM/controller tests, `supertest` for Express contracts, and Playwright for the small number of true layout/browser checks. Implementation pins exact compatible development-dependency versions rather than open ranges.

`package.json` exposes a documented `npm test` command that runs unit/property/API tests and browser checks once, never in watch mode. The command exits zero only if every phase passes; shell/process chaining stops and exits nonzero on the first failed phase. CI and local tests set mock mode or inject substitutes before importing the app.

### Property-test configuration

- Every property test runs at least 100 generated cases; Unicode/state-machine properties should use 200 or more where execution cost is low.
- `fast-check` shrinking is retained so failures report a minimal counterexample and seed/path for reproduction.
- Each correctness property is implemented by **one** property-based test; related assertions belong in that single property test rather than duplicate tests.
- Each test contains a comment in this exact format:

```js
// Feature: unified-animal-persona-chat, Property 5: Per-animal history matches a bounded chronological model
```

- Test generators explicitly cover composed/decomposed Unicode, astral code points, Unicode whitespace, isolated surrogates, markup-like text, 0/1/500/501 scalar boundaries, histories around 11/12/13 messages, all catalog animals, all reducer phases, stale request IDs, and each adapter outcome.
- Properties that involve effects use spies or an effect-returning controller harness; they never invoke live network or Bedrock.

### Required example and edge-case tests

#### Frontend/unit DOM

1. Opening a discovered encounter creates one empty list and one composer and sends no greeting/request.
2. Blank, 1-scalar, 500-scalar, and 501-scalar submissions have the required acceptance behavior.
3. A held pending promise plus repeated keyboard, click, touch-equivalent, and programmatic submit produces one guest bubble and one request.
4. Typing indicator and disabled state appear while pending and disappear on both success and failure.
5. Sender labels and an injected device-local timestamp are adjacent to their bubbles.
6. More than 12 messages restore only the latest 12 for the selected animal, with a second animal proving no leakage.
7. Failure retains one guest bubble; Retry makes one new request without another bubble.
8. Markup/script-like guest, animal, validation, and error text remains literal and creates no executable nodes.
9. A successful append requests scrolling of the newest message into view.
10. The encounter contains no fact/quiz/chat tabs, quiz controls, score/result state, or alternative content-request control.

#### API/service

1. Accept normalized messages of exactly 1 and 500 scalar values.
2. Reject non-string, Unicode-whitespace-only, unpaired-surrogate, and 501-scalar messages with HTTP 400 and zero Bedrock calls.
3. Reject inexact IDs (including case and whitespace variants) with HTTP 400 and zero response-service/Bedrock calls.
4. Reject malformed, oversized, role-invalid, non-chronological-contract, or current-message-mismatched histories.
5. Return only `{ reply, source }` on success with source exactly `bedrock` or `mock`.
6. Exercise Bedrock invocation error, deadline, absent/non-text/blank output, malformed structured output, identity mismatch, grounding failure, sentence overflow, and word overflow; each calls mock once and Bedrock once total.
7. Force mock mode and assert Bedrock/network substitutes are never touched.
8. Invoke identical fixtures through isolated service starts/processes and compare mock text byte-for-byte.
9. Run controlled valid/invalid persona candidates for every catalog animal.
10. Request `/api/fact` and `/api/quiz` (including POST, with representative bodies) and assert 404, no state mutation, no response-service call, and no Bedrock call.

#### Responsive browser checks

At minimum, run the encounter at 320, 430, and 768 CSS pixels. For empty, long unbroken, long wrapped, pending, failed/retryable, and 12-message states, assert `document.documentElement.scrollWidth <= viewport width`, the list and composer bounding boxes remain within the viewport/modal, the submit control remains reachable, and newest-message scrolling works. Use visual snapshots as supplementary evidence, not as the sole assertion.

### Regression protection for existing experience

Before conversation implementation changes, tests capture the current externally observable baseline for:

| Preserved area | Regression contract |
|---|---|
| Login | Submitting any details sets the explorer name/default and opens Home |
| Park selection | Four current parks render and selecting one sets the same active park/animals |
| Park map | Same bounds, minimum zoom, marker set, and recenter behavior |
| GPS | Same watch options, position update, and unavailable-location fallback |
| Demo Walk | Same ordered animal movement, modal pause, and stop behavior |
| Proximity/discovery | 40 m rule, nearest undiscovered encounter, discover action, and marker state |
| Persistence/counts | Same `mandai-go-discovered` storage and home/park counts |
| Journal | Same selected-park entries, locked state, and discovered-animal opening |

Leaflet, geolocation, timers, and localStorage are controlled substitutes in unit/integration tests. One browser smoke path verifies their composition without contacting map tiles. Conversation storage is separately asserted never to use localStorage. These tests satisfy Requirement 11 without refactoring or changing baseline decisions merely to support chat.

### Network isolation and process checks

Test setup denies unexpected outbound sockets/fetches. Bedrock adapters default to throwing substitutes unless a test injects an explicit fake. Browser tests abort external Leaflet/map-tile requests and use a local/stubbed Leaflet surface where map behavior itself is not under test. No test requires AWS credentials.

A CI/meta-test or documented verification step confirms the normal command terminates and exits zero, and a disposable intentionally failing fixture confirms the runner returns nonzero. The failing fixture is not included in the normal passing test discovery path.

### README verification checklist

Delivery review confirms that `README.md`:

1. gives the ordered guest-first flow: open discovered animal, wait for the guest's first valid message, send, show pending state, display animal reply;
2. explains one Bedrock Claude attempt in non-mock mode;
3. explains configured mock mode plus invocation-error, deadline, and unusable-output fallback;
4. defines exact `Mock_Input` as animal ID, normalized message, and ordered recent history;
5. provides the copyable non-watch `npm test` command;
6. states that separate fact/quiz UI and APIs were removed;
7. explains that facts and playful open-ended challenges are free-form chat with no multiple choice or scoring; and
8. provides setup/startup instructions for Bedrock and mock modes.

## Requirements Traceability

| Requirement | Primary design coverage | Verification coverage |
|---|---|---|
| 1. Unified Guest-Initiated Conversation | Browser data flow; Controller; Renderer; state machine | Properties 2–4; frontend DOM and responsive tests |
| 2. Message Identity and Time | Renderer; ConversationMessage | Properties 4 and 6; sender/time/scroll examples |
| 3. Recent Per-Animal History | Per-animal state; Store/Reducer; API history | Property 5; reload/isolation examples |
| 4. Pending, Typing, Duplicate, Retry | State machine; Store/Reducer; Renderer | Properties 3, 4, and 7; interaction lifecycle examples |
| 5. Animal Persona Responses | Grounding strategy; Response Validator; GroundingContext | Property 10; controlled persona tables |
| 6. Shared Validation | Shared validation; Catalog adapter; API route; literal renderer | Properties 1, 6, and 8; boundary/API tests |
| 7. Bedrock and Mock Fallback | Server pipeline; Bedrock adapter; deterministic mock | Properties 9–11; failure, isolation, and process tests |
| 8. Retirement of Fact/Quiz | Renderer; Retired route handling; ordinary intent design | Property 12; DOM absence and 404 integration tests |
| 9. Automated Verification | Entire Testing Strategy | One-shot property/unit/API/browser/regression suite |
| 10. Documentation | README/package component; README checklist | Documentation review and command smoke checks |
| 11. Existing Compatibility | Baseline exploration modules | Dedicated baseline regression matrix |

## Design Decisions and Rationale

1. **Reducer before effects:** pending state is committed synchronously before `fetch`, making duplicate prevention independent of event source or network timing.
2. **Thread state keyed by animal ID:** a map naturally prevents cross-animal leakage and leaves exploration/catalog objects unchanged.
3. **Cap after every append:** maintaining `<= 12` continuously is simpler and stronger than allowing an intermediate overflow.
4. **Current guest included as final history entry:** this directly fulfills sending Recent Conversation History while binding the separate `message` field to the chronological transcript; the server validates equality and avoids duplicating it in the model prompt.
5. **Exact ID instead of client animal objects:** identity and grounding cannot be altered by browser payloads.
6. **One shared validation implementation:** client/server agreement becomes testable rather than relying on duplicated regexes.
7. **Structured Bedrock output:** grounding IDs, speaker identity, sentence kinds, and curiosity count can be validated after one model call; unconstrained prose cannot provide the same deterministic boundary.
8. **One Bedrock attempt, then mock:** availability is preserved without hidden model retries, duplicate cost, or ambiguous source metadata.
9. **SHA-256 over canonical Mock Input:** deterministic selection is stable across process starts and independent of runtime random state.
10. **Transient UI excluded from history:** typing, errors, and retries are interface state, not conversation content, so the 12-message semantic remains unambiguous.
11. **Conversation memory is session-only:** no persistence API is introduced, preserving the explicit exclusion and making reload discard automatic.
12. **Regression tests around untouched modules:** compatibility is protected without redesigning maps, GPS, discovery, login, or the journal.

If implementation review reveals a product gap—especially a desired retry behavior after a newer message, richer Mandai grounding beyond the current catalog, or a need to persist conversations—the workflow should return to requirements clarification before implementation because each would change an approved boundary.