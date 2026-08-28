'use strict';

(function expose(factory) {
  let validation;
  let state;
  if (typeof module !== 'undefined' && module.exports) {
    validation = require('./message-validation');
    state = require('./conversation-state');
    module.exports = factory(validation, state);
  } else {
    globalThis.MandaiConversationUI = factory(
      globalThis.MandaiMessageValidation,
      globalThis.MandaiConversationState
    );
  }
})(function createUiApi(validation, state) {
  const validationMessages = {
    TYPE: 'Please enter a message.',
    UNPAIRED_SURROGATE: 'That message contains an unsupported character.',
    EMPTY: 'Write a message to start the conversation.',
    TOO_LONG: 'Keep your message to 500 characters or fewer.'
  };

  function normalizeChatResult(result) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return null;
    const keys = Object.keys(result).sort();
    if (keys.length !== 2 || keys[0] !== 'reply' || keys[1] !== 'source') return null;
    if (typeof result.reply !== 'string' || validation.hasUnpairedSurrogate(result.reply)) return null;
    const reply = result.reply.normalize('NFC').trim();
    if (!reply || [...reply].length > 2000 || !['bedrock', 'mock'].includes(result.source)) return null;
    return { reply, source: result.source };
  }

  function createConversationUI(options) {
    const { root, postChat } = options;
    const now = options.now || (() => new Date());
    const formatLocalTime = options.formatLocalTime || ((date) =>
      new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(date));
    const createRequestId = options.createRequestId || (() => `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    const store = options.store || state.createConversationStore();
    const list = root.querySelector('[data-chat-list]');
    const empty = root.querySelector('[data-chat-empty]');
    const status = root.querySelector('[data-chat-status]');
    const form = root.querySelector('[data-chat-form]');
    const input = root.querySelector('[data-chat-input]');
    const send = root.querySelector('[data-chat-send]');
    let activeAnimal = null;

    function currentThread() {
      return activeAnimal ? state.getThread(store, activeAnimal.id) : null;
    }

    function setActiveThread(thread) {
      state.setThread(store, thread.animalId, thread);
      if (activeAnimal?.id === thread.animalId) render();
      return thread;
    }

    function appendTextElement(parent, tag, attributes, text) {
      const element = parent.ownerDocument.createElement(tag);
      Object.entries(attributes || {}).forEach(([name, value]) => element.setAttribute(name, value));
      element.textContent = text;
      parent.appendChild(element);
      return element;
    }

    function render() {
      if (!activeAnimal) return;
      const thread = currentThread();
      root.querySelector('[data-chat-avatar]').textContent = activeAnimal.emoji;
      root.querySelector('[data-chat-name]').textContent = activeAnimal.persona?.nickname || activeAnimal.name;
      root.querySelector('[data-chat-presence]').textContent = `${activeAnimal.name} · ready when you are`;
      list.replaceChildren();
      status.replaceChildren();

      empty.hidden = thread.messages.length > 0;
      empty.textContent = thread.messages.length
        ? ''
        : `Start the conversation with ${activeAnimal.persona?.nickname || activeAnimal.name}. You send the first message.`;

      thread.messages.forEach((message) => {
        const item = root.ownerDocument.createElement('article');
        item.className = `chat-message chat-message--${message.role}`;
        item.setAttribute('data-chat-message', message.id);
        appendTextElement(item, 'span', { 'data-sender': '' }, message.sender);
        appendTextElement(item, 'p', { 'data-message-text': '' }, message.text);
        appendTextElement(item, 'time', { datetime: message.isoTime || '' }, message.time);
        list.appendChild(item);
      });

      const pending = thread.phase === 'pending';
      input.disabled = pending;
      send.disabled = pending;
      send.setAttribute('aria-busy', pending ? 'true' : 'false');

      if (pending) {
        appendTextElement(
          status,
          'span',
          { 'data-chat-typing': '', 'aria-live': 'polite' },
          `${activeAnimal.persona?.nickname || activeAnimal.name} is typing…`
        );
      } else if (thread.phase === 'failed') {
        appendTextElement(status, 'span', { 'data-chat-error': '' }, 'Reply unavailable. Your message is safe to retry.');
        const retryButton = appendTextElement(status, 'button', { type: 'button', 'data-chat-retry': '' }, 'Retry');
        retryButton.addEventListener('click', () => { retry(); });
      }

      const newest = list.lastElementChild;
      if (newest && typeof newest.scrollIntoView === 'function') newest.scrollIntoView({ block: 'nearest' });
    }

    function messageSnapshot(thread) {
      return thread.messages.map(({ role, text }) => ({ role, text }));
    }

    async function runRequest(animal, requestId, text) {
      const requestThread = state.getThread(store, animal.id);
      try {
        const result = normalizeChatResult(await postChat({
          animalId: animal.id,
          message: text,
          history: messageSnapshot(requestThread)
        }));
        if (!result) throw new Error('INVALID_CHAT_RESPONSE');
        const eventTime = now();
        const next = state.reduceConversation(state.getThread(store, animal.id), {
          type: 'REQUEST_SUCCEEDED',
          requestId,
          message: {
            id: `animal-${requestId}`,
            role: 'animal',
            sender: animal.name,
            text: result.reply,
            time: formatLocalTime(eventTime),
            isoTime: eventTime.toISOString(),
            source: result.source
          }
        });
        setActiveThread(next);
        return next.phase === 'idle';
      } catch (_error) {
        const next = state.reduceConversation(state.getThread(store, animal.id), {
          type: 'REQUEST_FAILED', requestId, error: 'Reply unavailable'
        });
        setActiveThread(next);
        return false;
      }
    }

    async function submit(rawValue = input.value) {
      if (!activeAnimal || currentThread().phase === 'pending') return false;
      const normalized = validation.normalizeMessage(rawValue);
      if (!normalized.ok) {
        status.textContent = validationMessages[normalized.code];
        return false;
      }

      const eventTime = now();
      const requestId = createRequestId();
      const next = state.reduceConversation(currentThread(), {
        type: 'SUBMIT_NEW',
        requestId,
        message: {
          id: `guest-${requestId}`,
          role: 'guest',
          sender: 'Guest',
          text: normalized.value,
          time: formatLocalTime(eventTime),
          isoTime: eventTime.toISOString()
        }
      });
      setActiveThread(next);
      input.value = '';
      return runRequest(activeAnimal, requestId, normalized.value);
    }

    async function retry() {
      if (!activeAnimal) return false;
      const thread = currentThread();
      if (thread.phase !== 'failed' || !thread.retry) return false;
      const requestId = createRequestId();
      const next = state.reduceConversation(thread, { type: 'RETRY', requestId });
      setActiveThread(next);
      return runRequest(activeAnimal, requestId, next.pending.text);
    }

    function open(animal) {
      activeAnimal = animal;
      state.getThread(store, animal.id);
      render();
      return currentThread();
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });

    return { open, submit, retry, render, getThread: currentThread, store };
  }

  return { createConversationUI };
});
