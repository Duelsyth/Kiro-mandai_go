'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createThread,
  createConversationStore,
  getThread,
  setThread,
  reduceConversation
} = require('../lib/conversation-state');

const guest = (id, text = `guest-${id}`) => ({ id, role: 'guest', text, sender: 'Guest', time: '09:00' });
const animal = (id, text = `animal-${id}`) => ({ id, role: 'animal', text, sender: 'Sumatran Orangutan', time: '09:01' });

test('opening a thread is empty, idle, and isolated per animal', () => {
  const store = createConversationStore();
  const orangutan = getThread(store, 'orangutan');
  assert.deepEqual(orangutan.messages, []);
  assert.equal(orangutan.phase, 'idle');

  setThread(store, 'orangutan', reduceConversation(orangutan, {
    type: 'SUBMIT_NEW', requestId: 'r1', message: guest('g1', 'Hello')
  }));
  assert.equal(getThread(store, 'orangutan').messages.length, 1);
  assert.equal(getThread(store, 'whitetiger').messages.length, 0);
});

test('submission is atomic and duplicate submissions are ignored while pending', () => {
  const initial = createThread('orangutan');
  const pending = reduceConversation(initial, {
    type: 'SUBMIT_NEW', requestId: 'r1', message: guest('g1', 'Hello')
  });
  assert.equal(pending.phase, 'pending');
  assert.equal(pending.messages.length, 1);

  const duplicate = reduceConversation(pending, {
    type: 'SUBMIT_NEW', requestId: 'r2', message: guest('g2', 'Hello again')
  });
  assert.equal(duplicate, pending);
  assert.equal(duplicate.messages.length, 1);
});

test('a matching success appends one animal reply and caps history at 12', () => {
  let thread = createThread('orangutan');
  for (let i = 0; i < 6; i += 1) {
    thread = reduceConversation(thread, {
      type: 'SUBMIT_NEW', requestId: `r${i}`, message: guest(`g${i}`)
    });
    thread = reduceConversation(thread, {
      type: 'REQUEST_SUCCEEDED', requestId: `r${i}`, message: animal(`a${i}`)
    });
  }
  thread = reduceConversation(thread, {
    type: 'SUBMIT_NEW', requestId: 'r6', message: guest('g6')
  });
  thread = reduceConversation(thread, {
    type: 'REQUEST_SUCCEEDED', requestId: 'r6', message: animal('a6')
  });

  assert.equal(thread.phase, 'idle');
  assert.equal(thread.messages.length, 12);
  assert.equal(thread.messages[0].id, 'g1');
  assert.equal(thread.messages.at(-1).id, 'a6');
});

test('failure retains one guest bubble and retry does not duplicate it', () => {
  let thread = reduceConversation(createThread('orangutan'), {
    type: 'SUBMIT_NEW', requestId: 'r1', message: guest('g1', 'Hello')
  });
  thread = reduceConversation(thread, {
    type: 'REQUEST_FAILED', requestId: 'r1', error: 'Connection failed'
  });
  assert.equal(thread.phase, 'failed');
  assert.equal(thread.messages.length, 1);

  thread = reduceConversation(thread, { type: 'RETRY', requestId: 'r2' });
  assert.equal(thread.phase, 'pending');
  assert.equal(thread.messages.length, 1);
  assert.equal(thread.pending.text, 'Hello');
});
