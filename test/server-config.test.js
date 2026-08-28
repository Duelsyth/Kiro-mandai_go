'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createBedrockAdapter, parseTimeoutMs } = require('../server');

test('timeout configuration accepts only bounded positive integers', () => {
  assert.equal(parseTimeoutMs(undefined), 8000);
  assert.equal(parseTimeoutMs('1500'), 1500);
  for (const invalid of ['0', '-1', 'NaN', 'Infinity', '1.5', '99', '30001']) {
    assert.equal(parseTimeoutMs(invalid), 8000, invalid);
  }
});

test('Bedrock adapter keeps system rules separate from untrusted user JSON', async () => {
  let requestBody;
  class FakeClient {
    async send(command) {
      requestBody = JSON.parse(command.input.body);
      return {
        body: new TextEncoder().encode(JSON.stringify({
          content: [{ type: 'text', text: '{"speakerAnimalId":"orangutan","sentences":[]}' }]
        }))
      };
    }
  }
  const adapter = createBedrockAdapter({ Client: FakeClient });
  await adapter.invoke({ system: 'trusted-system', user: '{"untrusted":true}', signal: new AbortController().signal });

  assert.deepEqual(requestBody.system, [{ type: 'text', text: 'trusted-system' }]);
  assert.deepEqual(requestBody.messages, [
    { role: 'user', content: [{ type: 'text', text: '{"untrusted":true}' }] }
  ]);
  assert.equal(requestBody.temperature, 0);
});

test('Bedrock adapter disables AWS SDK retries', () => {
  let receivedConfig;
  class FakeClient {
    constructor(config) { receivedConfig = config; }
  }
  createBedrockAdapter({ Client: FakeClient, region: 'ap-southeast-1' });
  assert.deepEqual(receivedConfig, { region: 'ap-southeast-1', maxAttempts: 1 });
});
