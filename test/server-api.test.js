'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createApp } = require('../lib/server-app');

function validBody(overrides = {}) {
  return {
    animalId: 'orangutan',
    message: 'How do you use leaves?',
    history: [{ role: 'guest', text: 'How do you use leaves?' }],
    ...overrides
  };
}

test('valid chat request uses exact catalog identity and returns source metadata', async () => {
  const calls = [];
  const app = createApp({
    responseService: { generate: async (input) => {
      calls.push(input);
      return { reply: 'I use broad leaves like umbrellas in the rainforest.', source: 'mock' };
    }}
  });

  const response = await request(app).post('/api/chat').send(validBody()).expect(200);
  assert.deepEqual(response.body, {
    reply: 'I use broad leaves like umbrellas in the rainforest.',
    source: 'mock'
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].animal.id, 'orangutan');
  assert.equal(calls[0].animal.name, 'Sumatran Orangutan');
});

test('API accepts exact 1 and 500 Unicode-scalar boundaries', async () => {
  let calls = 0;
  const app = createApp({
    responseService: { generate: async () => {
      calls += 1;
      return { reply: 'I am ready to chat.', source: 'mock' };
    } }
  });

  for (const message of ['🦧', '🦧'.repeat(500)]) {
    await request(app).post('/api/chat').send(validBody({
      message,
      history: [{ role: 'guest', text: message }]
    })).expect(200);
  }
  assert.equal(calls, 2);
});

test('invalid messages and animals are rejected before the response service', async () => {
  let calls = 0;
  const app = createApp({ responseService: { generate: async () => { calls += 1; } } });

  await request(app).post('/api/chat').send(validBody({ message: '   ', history: [] })).expect(400);
  await request(app).post('/api/chat').send(validBody({ message: 42, history: [{ role: 'guest', text: '42' }] })).expect(400);
  await request(app).post('/api/chat').send(validBody({ message: '\ud800', history: [{ role: 'guest', text: '\ud800' }] })).expect(400);
  await request(app).post('/api/chat').send(validBody({
    message: 'a'.repeat(501), history: [{ role: 'guest', text: 'a'.repeat(501) }]
  })).expect(400);
  await request(app).post('/api/chat').send(validBody({ animalId: 'Orangutan' })).expect(400);
  assert.equal(calls, 0);
});

test('history must be bounded and end with the normalized current guest message', async () => {
  let calls = 0;
  const app = createApp({ responseService: { generate: async () => { calls += 1; } } });

  await request(app).post('/api/chat').send(validBody({
    history: [{ role: 'animal', text: 'Different last message' }]
  })).expect(400);
  await request(app).post('/api/chat').send(validBody({
    history: Array.from({ length: 13 }, (_, index) => ({ role: index % 2 ? 'animal' : 'guest', text: `m${index}` }))
  })).expect(400);
  assert.equal(calls, 0);
});

test('retired fact and quiz endpoints return 404 without response generation', async () => {
  let calls = 0;
  const app = createApp({ responseService: { generate: async () => { calls += 1; } } });

  await request(app).post('/api/fact').send({}).expect(404);
  await request(app).post('/api/quiz').send({}).expect(404);
  await request(app).get('/api/fact').expect(404);
  await request(app).get('/api/quiz').expect(404);
  assert.equal(calls, 0);
});
