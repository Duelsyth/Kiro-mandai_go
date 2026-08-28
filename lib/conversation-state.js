'use strict';

(function expose(factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.MandaiConversationState = api;
})(function createConversationStateApi() {
  const HISTORY_LIMIT = 12;

  function createThread(animalId) {
    return {
      animalId,
      messages: [],
      phase: 'idle',
      pending: null,
      retry: null,
      error: null
    };
  }

  function appendAndCap(messages, message, limit = HISTORY_LIMIT) {
    return [...messages, message].slice(-limit);
  }

  function reduceConversation(thread, action) {
    switch (action.type) {
      case 'SUBMIT_NEW':
        if (thread.phase === 'pending') return thread;
        return {
          ...thread,
          messages: appendAndCap(thread.messages, action.message),
          phase: 'pending',
          pending: {
            requestId: action.requestId,
            text: action.message.text,
            messageId: action.message.id
          },
          retry: null,
          error: null
        };
      case 'REQUEST_SUCCEEDED':
        if (thread.phase !== 'pending' || thread.pending?.requestId !== action.requestId) return thread;
        return {
          ...thread,
          messages: appendAndCap(thread.messages, action.message),
          phase: 'idle',
          pending: null,
          retry: null,
          error: null
        };
      case 'REQUEST_FAILED':
        if (thread.phase !== 'pending' || thread.pending?.requestId !== action.requestId) return thread;
        return {
          ...thread,
          phase: 'failed',
          pending: null,
          retry: {
            text: thread.pending.text,
            messageId: thread.pending.messageId
          },
          error: action.error || 'Reply unavailable'
        };
      case 'RETRY':
        if (thread.phase !== 'failed' || !thread.retry) return thread;
        return {
          ...thread,
          phase: 'pending',
          pending: {
            requestId: action.requestId,
            text: thread.retry.text,
            messageId: thread.retry.messageId
          },
          error: null
        };
      default:
        return thread;
    }
  }

  function createConversationStore() {
    return new Map();
  }

  function getThread(store, animalId) {
    if (!store.has(animalId)) store.set(animalId, createThread(animalId));
    return store.get(animalId);
  }

  function setThread(store, animalId, thread) {
    store.set(animalId, thread);
    return thread;
  }

  return {
    HISTORY_LIMIT,
    createThread,
    appendAndCap,
    reduceConversation,
    createConversationStore,
    getThread,
    setThread
  };
});
