'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fc = require('fast-check');

const {
  hasUnpairedSurrogate,
  countUnicodeScalars,
  normalizeMessage
} = require('../lib/message-validation');

test('normalizes NFC, trims Unicode whitespace, and counts scalars', () => {
  const result = normalizeMessage('  cafe\u0301 🦧  ');
  assert.deepEqual(result, { ok: true, value: 'café 🦧', scalarCount: 6 });
  assert.equal(countUnicodeScalars('🦧'), 1);
});

test('accepts the 1 and 500 scalar boundaries', () => {
  assert.equal(normalizeMessage('a').ok, true);
  const max = normalizeMessage('🦧'.repeat(500));
  assert.equal(max.ok, true);
  assert.equal(max.scalarCount, 500);
});

test('rejects non-string, blank, oversized, and unpaired surrogate input', () => {
  assert.equal(normalizeMessage(null).code, 'TYPE');
  assert.equal(normalizeMessage('\u2003\n').code, 'EMPTY');
  assert.equal(normalizeMessage('a'.repeat(501)).code, 'TOO_LONG');
  assert.equal(normalizeMessage('\ud800hello').code, 'UNPAIRED_SURROGATE');
  assert.equal(hasUnpairedSurrogate('ok 🐅'), false);
  assert.equal(hasUnpairedSurrogate('\udc00'), true);
});

test('accepted normalized values always contain 1 to 500 Unicode scalars', () => {
  fc.assert(fc.property(fc.fullUnicodeString(), (value) => {
    const result = normalizeMessage(value);
    if (!result.ok) return true;
    return result.scalarCount >= 1 && result.scalarCount <= 500 &&
      result.scalarCount === countUnicodeScalars(result.value) &&
      !hasUnpairedSurrogate(result.value);
  }), { numRuns: 200 });
});
