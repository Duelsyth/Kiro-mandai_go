// ---------------------------------------------------------------------------
// Mandai Go — AI backend
// A small Express server that powers two features via Amazon Bedrock:
//   1. Personalised animal facts + quizzes   (POST /api/fact, /api/quiz)
//   2. Ask-the-animal chat                    (POST /api/chat)
//
// Bedrock credentials must NEVER live in the browser, so the frontend calls
// this server and this server calls Bedrock using AWS credentials from the
// standard credential chain (env vars, shared config, or an IAM role).
//
// If Bedrock is unavailable (no AWS access at the workshop, throttling, etc.)
// the server transparently falls back to canned "mock" responses so the demo
// always works.
// ---------------------------------------------------------------------------

const express = require("express");
const path = require("path");

const {
  BedrockRuntimeClient,
  InvokeModelCommand
} = require("@aws-sdk/client-bedrock-runtime");

const app = express();
app.use(express.json());

// Serve the static frontend from this same folder
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const REGION = process.env.AWS_REGION || "us-east-1";
// Anthropic Claude on Bedrock. Override with BEDROCK_MODEL_ID if needed.
const MODEL_ID = process.env.BEDROCK_MODEL_ID || "anthropic.claude-3-haiku-20240307-v1:0";

// USE_MOCK=1 forces mock mode (great for offline workshops).
const FORCE_MOCK = process.env.USE_MOCK === "1";

let bedrock = null;
if (!FORCE_MOCK) {
  bedrock = new BedrockRuntimeClient({ region: REGION });
}

// ---------------------------------------------------------------------------
// Bedrock helper — calls Claude with a system + user prompt, returns text.
// ---------------------------------------------------------------------------
async function callBedrock({ system, user, maxTokens = 400 }) {
  const body = {
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: maxTokens,
    temperature: 0.8,
    system,
    messages: [{ role: "user", content: [{ type: "text", text: user }] }]
  };

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(body)
  });

  const res = await bedrock.send(command);
  const payload = JSON.parse(new TextDecoder().decode(res.body));
  // Claude returns content as an array of blocks
  return (payload.content || []).map((b) => b.text).join("").trim();
}

// Try Bedrock, fall back to a mock generator on any failure.
async function withFallback(mockFn, realFn) {
  if (FORCE_MOCK || !bedrock) return { source: "mock", ...(await mockFn()) };
  try {
    const data = await realFn();
    return { source: "bedrock", ...data };
  } catch (err) {
    console.warn("[bedrock] falling back to mock:", err.name || err.message);
    return { source: "mock", ...(await mockFn()) };
  }
}

// Pull the first JSON object out of a model response (handles stray prose/fences)
function extractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("no JSON in model output");
  return JSON.parse(match[0]);
}

// ---------------------------------------------------------------------------
// Guest profile → a short phrase we can drop into prompts for personalisation.
// ---------------------------------------------------------------------------
function audiencePhrase(profile = {}) {
  const age = (profile.ageGroup || "family").toLowerCase();
  const interest = profile.interest ? ` who is especially curious about ${profile.interest}` : "";
  const map = {
    kid: "a curious 7-year-old child",
    family: "a family with young children",
    teen: "a teenager",
    adult: "an adult wildlife enthusiast"
  };
  return (map[age] || map.family) + interest;
}

// ---------------------------------------------------------------------------
// 1) Personalised fact
// ---------------------------------------------------------------------------
app.post("/api/fact", async (req, res) => {
  const { animal = {}, profile = {} } = req.body || {};
  const who = audiencePhrase(profile);

  const result = await withFallback(
    async () => ({
      fact: mockFact(animal, profile)
    }),
    async () => {
      const text = await callBedrock({
        system:
          "You are a friendly wildlife educator at Mandai Wildlife Parks in Singapore. " +
          "Write one delightful, accurate fun fact. Keep it to 2 short sentences, " +
          "warm and vivid. No preamble.",
        user: `Give a fun fact about the ${animal.name} (${animal.sci}) tailored for ${who}.`,
        maxTokens: 180
      });
      return { fact: text };
    }
  );

  res.json(result);
});

// ---------------------------------------------------------------------------
// 2) Personalised quiz (single multiple-choice question)
// ---------------------------------------------------------------------------
app.post("/api/quiz", async (req, res) => {
  const { animal = {}, profile = {} } = req.body || {};
  const who = audiencePhrase(profile);

  const result = await withFallback(
    async () => mockQuiz(animal),
    async () => {
      const text = await callBedrock({
        system:
          "You write fun, accurate multiple-choice wildlife quiz questions for " +
          "Mandai Wildlife Parks. Respond ONLY with strict JSON, no markdown.",
        user:
          `Create one multiple-choice question about the ${animal.name} (${animal.sci}) ` +
          `for ${who}. Return JSON exactly like: ` +
          `{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"..."}`,
        maxTokens: 300
      });
      const quiz = extractJson(text);
      return {
        question: quiz.question,
        options: quiz.options,
        answerIndex: quiz.answerIndex,
        explanation: quiz.explanation
      };
    }
  );

  res.json(result);
});

// ---------------------------------------------------------------------------
// 3) Ask-the-animal chat — AI answers in the animal's playful "voice"
// ---------------------------------------------------------------------------
app.post("/api/chat", async (req, res) => {
  const { animal = {}, message = "", history = [], profile = {} } = req.body || {};
  const who = audiencePhrase(profile);

  const result = await withFallback(
    async () => ({ reply: mockChat(animal, message) }),
    async () => {
      const transcript = history
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Guest" : animal.name}: ${m.text}`)
        .join("\n");

      const text = await callBedrock({
        system:
          `You ARE a ${animal.name} (${animal.sci}) living at Mandai Wildlife Parks. ` +
          `Speak in first person as this animal: playful, friendly, and a little cheeky, ` +
          `but every fact you share must be scientifically accurate. Keep replies to 2-3 ` +
          `short sentences. You are talking to ${who}. Never break character or mention AI.`,
        user:
          (transcript ? `Conversation so far:\n${transcript}\n\n` : "") +
          `Guest asks: "${message}"`,
        maxTokens: 220
      });
      return { reply: text };
    }
  );

  res.json(result);
});

// Simple health/status endpoint (handy for the demo)
app.get("/api/status", (_req, res) => {
  res.json({ mode: FORCE_MOCK || !bedrock ? "mock" : "bedrock", model: MODEL_ID, region: REGION });
});

// ---------------------------------------------------------------------------
// Mock generators — deterministic-ish, character-appropriate fallbacks
// ---------------------------------------------------------------------------
function mockFact(animal, profile) {
  const base = animal.fact || `The ${animal.name} is a remarkable animal.`;
  const age = (profile.ageGroup || "family").toLowerCase();
  if (age === "kid") return `${base} Isn't that amazing? 🌟`;
  if (age === "adult") return `${base} Conservation programmes at Mandai help protect species like this.`;
  return base;
}

function mockQuiz(animal) {
  const banks = {
    orangutan: {
      question: "What clever thing do orangutans do with leaves?",
      options: ["Use them as umbrellas", "Weave baskets", "Write messages", "Play music"],
      answerIndex: 0,
      explanation: "Orangutans hold big leaves over their heads like umbrellas in the rain!"
    },
    whitetiger: {
      question: "How far away can a tiger's roar be heard?",
      options: ["50 metres", "500 metres", "Up to 3 km", "Only up close"],
      answerIndex: 2,
      explanation: "A tiger's roar can carry up to 3 km through the forest."
    },
    flamingo: {
      question: "Why are flamingos pink?",
      options: ["They are born pink", "From the food they eat", "From the sun", "They paint themselves"],
      answerIndex: 1,
      explanation: "Pigments in the shrimp and algae they eat turn their feathers pink."
    }
  };
  const q = banks[animal.id] || {
    question: `Where might you find the ${animal.name} at Mandai?`,
    options: [animal.park || "Singapore Zoo", "The car park", "A cafe", "The gift shop"],
    answerIndex: 0,
    explanation: `You can meet the ${animal.name} at ${animal.park || "the parks"}.`
  };
  return q;
}

function mockChat(animal, message) {
  const m = (message || "").toLowerCase();
  const name = animal.name || "animal";
  if (m.includes("eat") || m.includes("food"))
    return `Oh, I love snack time! As a ${name}, I have my favourite foods here at Mandai. What do you like to eat?`;
  if (m.includes("sleep"))
    return `I curl up in my favourite spot to rest. Even a ${name} needs good sleep!`;
  if (m.includes("name"))
    return `I'm a ${name}! Lovely to meet you. Ask me anything about my life here.`;
  return `Great question! As a ${name}, life at Mandai is full of adventure. ${animal.fact || ""}`;
}

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  const mode = FORCE_MOCK || !bedrock ? "MOCK" : "BEDROCK";
  console.log(`Mandai Go server on http://localhost:${PORT}  [AI mode: ${mode}]`);
});
