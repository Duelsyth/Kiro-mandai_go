'use strict';

(function expose(factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.MandaiMessageValidation = api;
})(function createValidationApi() {
  function hasUnpairedSurrogate(value) {
    if (typeof value !== 'string') return false;
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = value.charCodeAt(index + 1);
        if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
        index += 1;
      } else if (code >= 0xdc00 && code <= 0xdfff) {
        return true;
      }
    }
    return false;
  }

  function countUnicodeScalars(value) {
    return Array.from(value).length;
  }

  function normalizeMessage(value) {
    if (typeof value !== 'string') return { ok: false, code: 'TYPE' };
    if (hasUnpairedSurrogate(value)) return { ok: false, code: 'UNPAIRED_SURROGATE' };

    const normalized = value.normalize('NFC').trim();
    const scalarCount = countUnicodeScalars(normalized);
    if (scalarCount === 0) return { ok: false, code: 'EMPTY' };
    if (scalarCount > 500) return { ok: false, code: 'TOO_LONG' };
    return { ok: true, value: normalized, scalarCount };
  }

  return { hasUnpairedSurrogate, countUnicodeScalars, normalizeMessage };
});
