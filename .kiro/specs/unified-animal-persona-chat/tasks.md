# Implementation Plan

- [x] 1. Create shared Unicode-safe message validation
  - Add NFC normalization, Unicode whitespace trimming, scalar counting, and unpaired-surrogate rejection.
  - Share the same contract between browser and API.
  - _Requirements: 6.1, 6.2, 6.4_

- [x] 2. Build atomic per-animal conversation state
  - Add isolated session threads keyed by exact animal ID.
  - Commit pending state before effects, cap history at 12, ignore stale responses, and retain retry data without duplicating guest messages.
  - _Requirements: 1.3, 3.1-3.4, 4.1-4.5_

- [x] 3. Replace encounter tabs with one guest-first message interface
  - Remove fact, quiz, and chat tabs plus all multiple-choice controls.
  - Add persona header, empty state, sender-labelled timestamped bubbles, typing state, one composer, and retry control.
  - Ensure opening a discovered animal creates no message and sends no request.
  - _Requirements: 1.1-1.5, 2.1-2.3, 8.1-8.4_

- [x] 4. Add canonical animal personas and grounded response service
  - Define distinct nicknames, traits, voices, and controlled facts for every catalog animal.
  - Build first-person Mandai-grounded prompts, enforce short replies, block unsafe wildlife advice, and support deterministic species-specific mock replies.
  - _Requirements: 5.1-5.7, 7.1-7.5_

- [x] 5. Harden and simplify the API
  - Accept exact server-owned animal IDs, normalized messages, and bounded chronological history.
  - Add one Bedrock attempt with timeout/abort and deterministic fallback.
  - Return stable validation errors and retire `/api/fact` plus `/api/quiz` with 404.
  - _Requirements: 6.3-6.7, 7.2-7.6, 8.2_

- [x] 6. Add one-shot automated verification
  - Cover validation properties, reducer transitions, guest-first DOM state, duplicate suppression, retry, grounding prompt, deterministic fallback, API rejection, and retired endpoints.
  - _Requirements: 9.1-9.5, 11.1-11.8_

- [x] 7. Update project documentation and Kiro steering
  - Document the guest-first flow, Bedrock/mock behavior, API contract, tests, removed quiz/fact surfaces, and module structure.
  - _Requirements: 10.1-10.5_

- [x] 8. Complete release verification
  - Run the full test suite and mock-server health/API smoke.
  - Exercise mobile login, park selection, Demo Walk, discovery, zero-request empty state, first message, persona reply, timestamps, and journal reopen.
  - Check console errors and responsive layout, review diff, then commit the isolated branch.
  - _Requirements: 9.1-9.5, 11.1-11.8_
