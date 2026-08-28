'use strict';

const path = require('node:path');
const express = require('express');
const { ANIMALS } = require('../animals');
const { normalizeMessage } = require('./message-validation');

const animalCatalog = new Map(ANIMALS.map((animal) => [animal.id, Object.freeze(animal)]));
const HISTORY_LIMIT = 12;

function validationError(res, code, field, message) {
  return res.status(400).json({ error: { code, field, message } });
}

function normalizeHistory(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > HISTORY_LIMIT) {
    return { ok: false };
  }
  const history = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || !['guest', 'animal'].includes(entry.role)) {
      return { ok: false };
    }
    const normalized = normalizeMessage(entry.text);
    if (!normalized.ok) return { ok: false };
    history.push({ role: entry.role, text: normalized.value });
  }
  return { ok: true, value: history };
}

function createApp({
  responseService,
  staticDir = path.join(__dirname, '..'),
  status = { mode: 'mock' }
} = {}) {
  if (!responseService || typeof responseService.generate !== 'function') {
    throw new TypeError('createApp requires a responseService');
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/status', (_req, res) => res.json(status));

  app.all('/api/fact', (_req, res) => res.sendStatus(404));
  app.all('/api/quiz', (_req, res) => res.sendStatus(404));

  app.post('/api/chat', async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return validationError(res, 'INVALID_BODY', 'body', 'A JSON object is required.');
    }

    const animal = typeof body.animalId === 'string' ? animalCatalog.get(body.animalId) : undefined;
    if (!animal) {
      return validationError(res, 'INVALID_ANIMAL', 'animalId', 'Choose a supported animal.');
    }

    const message = normalizeMessage(body.message);
    if (!message.ok) {
      return validationError(
        res,
        'INVALID_MESSAGE',
        'message',
        'Message must contain between 1 and 500 supported characters.'
      );
    }

    const history = normalizeHistory(body.history);
    if (!history.ok) {
      return validationError(res, 'INVALID_HISTORY', 'history', 'Conversation history is invalid.');
    }
    const last = history.value.at(-1);
    if (last.role !== 'guest' || last.text !== message.value) {
      return validationError(res, 'INVALID_HISTORY', 'history', 'Conversation history must end with the current message.');
    }

    try {
      const result = await responseService.generate({
        animal,
        message: message.value,
        history: history.value
      });
      if (!result || typeof result.reply !== 'string' || !['bedrock', 'mock'].includes(result.source)) {
        throw new Error('INVALID_RESPONSE_SERVICE_RESULT');
      }
      return res.json({ reply: result.reply, source: result.source });
    } catch (error) {
      console.error(`[chat] response unavailable: ${error.message || error.name}`);
      return res.status(503).json({
        error: { code: 'REPLY_UNAVAILABLE', message: 'The animal could not reply just now.' }
      });
    }
  });

  app.use(express.static(staticDir));

  app.use((error, _req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400) {
      return res.status(400).json({
        error: { code: 'INVALID_JSON', field: 'body', message: 'Request body must be valid JSON.' }
      });
    }
    return next(error);
  });

  return app;
}

module.exports = { createApp, animalCatalog, normalizeHistory };
