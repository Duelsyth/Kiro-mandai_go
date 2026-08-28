'use strict';

const {
  BedrockRuntimeClient,
  InvokeModelCommand
} = require('@aws-sdk/client-bedrock-runtime');
const { createApp } = require('./lib/server-app');
const { createAnimalResponseService } = require('./lib/persona-service');

const PORT = Number(process.env.PORT || 3000);
const REGION = process.env.AWS_REGION || 'us-east-1';
const MODEL_ID = process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-haiku-20240307-v1:0';
const FORCE_MOCK = process.env.USE_MOCK === '1';

function parseTimeoutMs(value, fallback = 8000) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 100 && parsed <= 30000 ? parsed : fallback;
}

const TIMEOUT_MS = parseTimeoutMs(process.env.BEDROCK_TIMEOUT_MS);

function createBedrockAdapter({
  Client = BedrockRuntimeClient,
  region = REGION,
  modelId = MODEL_ID
} = {}) {
  const client = new Client({ region, maxAttempts: 1 });
  return {
    async invoke({ system, user, signal }) {
      const command = new InvokeModelCommand({
        modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify({
          anthropic_version: 'bedrock-2023-05-31',
          max_tokens: 320,
          temperature: 0,
          system: [{ type: 'text', text: system }],
          messages: [{ role: 'user', content: [{ type: 'text', text: user }] }]
        })
      });
      const response = await client.send(command, { abortSignal: signal });
      const payload = JSON.parse(new TextDecoder().decode(response.body));
      return (payload.content || []).map((block) => block.text || '').join('').trim();
    }
  };
}

function buildProductionApp() {
  const bedrock = FORCE_MOCK ? null : createBedrockAdapter();
  const responseService = createAnimalResponseService({
    useMock: FORCE_MOCK,
    bedrock,
    timeoutMs: TIMEOUT_MS
  });
  return createApp({
    responseService,
    status: {
      mode: FORCE_MOCK ? 'mock' : 'bedrock',
      model: MODEL_ID,
      region: REGION
    }
  });
}

if (require.main === module) {
  buildProductionApp().listen(PORT, () => {
    console.log(`Mandai Go server on http://localhost:${PORT} [AI mode: ${FORCE_MOCK ? 'MOCK' : 'BEDROCK'}]`);
  });
}

module.exports = { buildProductionApp, createBedrockAdapter, parseTimeoutMs };
