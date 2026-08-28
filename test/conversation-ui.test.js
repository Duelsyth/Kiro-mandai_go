'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const { createConversationUI } = require('../lib/conversation-ui');

function fixture() {
  const dom = new JSDOM(`<!doctype html><body>
    <section id="chat">
      <header><span data-chat-avatar></span><strong data-chat-name></strong><span data-chat-presence></span></header>
      <div data-chat-empty></div>
      <div data-chat-list role="log"></div>
      <div data-chat-status role="status"></div>
      <form data-chat-form><input data-chat-input maxlength="500"><button data-chat-send>Send</button></form>
    </section>
  </body>`);
  return { dom, root: dom.window.document.querySelector('#chat') };
}

const animal = {
  id: 'orangutan', name: 'Sumatran Orangutan', emoji: '🦧',
  persona: { nickname: 'Rimba' }
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('opening an animal shows an empty guest-first thread and sends no request', () => {
  const { root } = fixture();
  let calls = 0;
  const ui = createConversationUI({ root, postChat: async () => { calls += 1; } });
  ui.open(animal);

  assert.equal(calls, 0);
  assert.equal(root.querySelectorAll('[data-chat-message]').length, 0);
  assert.match(root.querySelector('[data-chat-empty]').textContent, /start.*Rimba/i);
  assert.equal(root.querySelectorAll('[data-chat-form]').length, 1);
});

test('switching animals restores isolated recent threads without new requests', async () => {
  const { root } = fixture();
  let calls = 0;
  const ui = createConversationUI({
    root,
    postChat: async ({ animalId }) => {
      calls += 1;
      return { reply: `I am the ${animalId} reply.`, source: 'mock' };
    }
  });
  const tiger = { id: 'white-tiger', name: 'White Tiger', emoji: '🐯', persona: { nickname: 'Shira' } };

  ui.open(animal);
  await ui.submit('Orangutan question');
  ui.open(tiger);
  assert.equal(root.querySelectorAll('[data-chat-message]').length, 0);
  await ui.submit('Tiger question');
  ui.open(animal);

  assert.equal(calls, 2);
  assert.deepEqual(
    [...root.querySelectorAll('[data-message-text]')].map((node) => node.textContent),
    ['Orangutan question', 'I am the orangutan reply.']
  );
});

test('submission renders one guest bubble, one typing state, and blocks duplicates', async () => {
  const { root } = fixture();
  const pending = deferred();
  let calls = 0;
  const ui = createConversationUI({
    root,
    now: () => new Date('2026-08-28T09:05:00'),
    formatLocalTime: () => '09:05',
    postChat: async () => { calls += 1; return pending.promise; }
  });
  ui.open(animal);

  const first = ui.submit('Hello there');
  const duplicate = await ui.submit('Hello again');
  assert.equal(duplicate, false);
  assert.equal(calls, 1);
  assert.equal(root.querySelectorAll('.chat-message--guest').length, 1);
  assert.equal(root.querySelector('[data-sender]').textContent, 'Guest');
  assert.equal(root.querySelector('time').textContent, '09:05');
  assert.match(root.querySelector('[data-chat-typing]').textContent, /Rimba.*typing/i);
  assert.equal(root.querySelector('[data-chat-send]').disabled, true);

  pending.resolve({ reply: 'I use leaves as umbrellas when rainforest rain arrives.', source: 'mock' });
  assert.equal(await first, true);
  assert.equal(root.querySelectorAll('.chat-message--animal').length, 1);
  assert.equal(root.querySelectorAll('.chat-message--animal [data-sender]')[0].textContent, 'Sumatran Orangutan');
  assert.equal(root.querySelectorAll('[data-chat-typing]').length, 0);
  assert.equal(root.querySelector('[data-chat-send]').disabled, false);
});

test('malformed success payload enters retryable failure state', async () => {
  const { root } = fixture();
  const malformedPayloads = [
    null,
    {},
    { reply: '', source: 'mock' },
    { reply: 'Hello', source: 'unknown' },
    { reply: 'Hello', source: 'mock', extra: true }
  ];

  for (const payload of malformedPayloads) {
    const ui = createConversationUI({ root, postChat: async () => payload });
    ui.open(animal);
    assert.equal(await ui.submit('Hello'), false);
    assert.equal(ui.getThread().phase, 'failed');
    assert.equal(root.querySelectorAll('.chat-message--animal').length, 0);
    assert.ok(root.querySelector('[data-chat-retry]'));
  }
});

test('failed send offers retry without adding a second guest bubble', async () => {
  const { root } = fixture();
  let attempt = 0;
  const ui = createConversationUI({
    root,
    postChat: async () => {
      attempt += 1;
      if (attempt === 1) throw new Error('offline');
      return { reply: 'I am back among the treetops.', source: 'mock' };
    }
  });
  ui.open(animal);
  assert.equal(await ui.submit('Are you there?'), false);
  assert.equal(root.querySelectorAll('.chat-message--guest').length, 1);
  assert.ok(root.querySelector('[data-chat-retry]'));

  assert.equal(await ui.retry(), true);
  assert.equal(attempt, 2);
  assert.equal(root.querySelectorAll('.chat-message--guest').length, 1);
  assert.equal(root.querySelectorAll('.chat-message--animal').length, 1);
});
