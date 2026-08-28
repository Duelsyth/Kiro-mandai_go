# Requirements Document

## Introduction

Unified Animal Persona Chat replaces Mandai Go's separate New fact, Quiz, and Chat interactions with one mobile conversation between a Guest and a discovered animal. The conversation uses a familiar mobile-messaging presentation while retaining the existing Amazon Bedrock Claude integration and deterministic mock fallback. The feature keeps animal replies concise, scientifically accurate, grounded in Mandai context, and recognizably tailored to each species.

This document defines the new feature's functional requirements and boundaries. Design decisions and implementation tasks are intentionally deferred to later workflow phases.

## Scope Boundaries

### In Scope

- One Guest-initiated Unified_Conversation for each discovered animal.
- Species-appropriate Animal_Personas, recent per-animal conversation context, sender identity, timestamps, typing state, retry behavior, and duplicate-send protection.
- Shared client-side and server-side validation for messages and exact animal identifiers.
- Amazon Bedrock Claude responses with a deterministic mock fallback.
- Automated tests for new behavior and regression boundaries.
- README guidance for the Unified_Conversation, Bedrock and mock behavior, setup, startup, and tests.

### Explicitly Excluded

- Automatic animal greetings before the Guest sends a message.
- New fact tabs, quiz tabs, chat tabs, quiz screens, quiz modes, multiple-choice controls, quiz submission, quiz scoring, quiz results, and quiz APIs.
- Separate fact-generation APIs or user-interface controls.
- Changes to GPS discovery, proximity rules, park selection, park maps, map bounds, the wildlife journal, login, discovery persistence, or discovery counts.
- New authentication, cross-device synchronization, persistent accounts, persistent conversation storage, voice input, speech output, or image messaging.

## Glossary

- **Animal_Catalog**: The authoritative Mandai Go collection of supported Animal_Records, indexed by exact animal identifier.
- **Animal_Encounter**: The existing modal experience opened for an animal discovered through Mandai Go.
- **Animal_Message**: A response authored in the Selected_Animal's first-person singular persona.
- **Animal_Persona**: A stable voice characterized by the Selected_Animal's species, known behavior, Animal_Record, and Mandai_Grounding_Context.
- **Animal_Record**: A catalog entry containing the animal identifier, common name, scientific name, species facts, and Mandai park.
- **Animal_Response_Service**: The server-side component that produces Animal_Messages after the API_Server validates a conversation request.
- **API_Server**: The Mandai Go Express service that receives browser API requests.
- **Bedrock_Claude**: The configured Anthropic Claude model accessed through Amazon Bedrock by the API_Server.
- **Browser_Session**: The in-memory period from loading Mandai Go until the browser page is reloaded or closed.
- **Chat_API**: The `POST /api/chat` endpoint used for Unified_Conversation requests and responses.
- **Content_Request_Control**: A user-interface control that requests animal-generated fact, challenge, or conversation content.
- **Conversation_History**: The ordered Guest_Messages and successful Animal_Messages associated with one Selected_Animal.
- **Conversation_UI**: The browser component that displays the Unified_Conversation and accepts Guest_Messages.
- **Curiosity_Prompt**: One optional, context-relevant question or playful open-ended challenge included as ordinary chat content without multiple-choice options, quiz mode, scoring, or result state.
- **Deterministic_Mock_Fallback**: The local response path that produces identical Animal_Message text across invocations and process restarts for identical Mock_Input.
- **Device_Local_Time**: The message event time formatted from the Guest's device locale as hour and minute without a date.
- **Guest**: A Mandai Go visitor using the application.
- **Guest_Message**: Text proposed or submitted by the Guest.
- **Mandai_Grounded**: Supported by the Selected_Animal's Animal_Record or Mandai_Grounding_Context without invented exhibit, care, conservation, or operational details.
- **Mandai_Grounding_Context**: Server-controlled Mandai context supplied for Animal_Message generation.
- **Message_Composer**: The text input and submission control within the Conversation_UI.
- **Message_Timestamp**: The Device_Local_Time displayed for a message event.
- **Mock_Input**: The exact Selected_Animal identifier, Normalized_Message, and ordered Recent_Conversation_History supplied to the Deterministic_Mock_Fallback.
- **Non_Sensitive_Validation_Error**: An error response that identifies the invalid field or rule without echoing submitted message content, stack details, credentials, Animal_Records, or model request and response payloads.
- **Normalized_Message**: A string with no Unpaired_Surrogate after Unicode_NFC_Normalization followed by removal of leading and trailing Unicode_Whitespace.
- **Pending_Reply_State**: The interval beginning when the Conversation_UI accepts a Valid_Guest_Message and ending when the corresponding Chat_API request succeeds or fails.
- **Recent_Conversation_History**: The latest 12 total messages in a Selected_Animal's Conversation_History, retained in chronological order during the Browser_Session.
- **Retry_Control**: A control associated with a failed Guest_Message that resubmits the retained Guest_Message without adding another Guest_Message bubble.
- **Selected_Animal**: The discovered animal whose Animal_Encounter is currently open.
- **Shared_Message_Normalization**: The client-side and server-side procedure that verifies string type, rejects Unpaired_Surrogates, applies Unicode_NFC_Normalization, trims Unicode_Whitespace, and counts Unicode_Scalar_Values.
- **Typing_Indicator**: A visible status adjacent to the conversation that names the Selected_Animal during Pending_Reply_State.
- **Unicode_NFC_Normalization**: Unicode Normalization Form C applied to a string.
- **Unicode_Scalar_Value**: A Unicode code point excluding surrogate code points; message limits count Unicode_Scalar_Values rather than UTF-16 code units.
- **Unicode_Whitespace**: Characters classified as whitespace by the Unicode standard.
- **Unified_Animal_Persona_Chat**: The complete feature defined by this document.
- **Unified_Conversation**: The single chronological message thread between the Guest and one Selected_Animal.
- **Unpaired_Surrogate**: A UTF-16 surrogate code unit that is not part of a valid high-surrogate and low-surrogate pair.
- **Unusable_Bedrock_Response**: A Bedrock_Claude result that is absent, non-textual, blank after Shared_Message_Normalization, or violates the Animal_Message sentence, word, persona, identity, or grounding constraints.
- **Valid_Guest_Message**: A Normalized_Message containing between 1 and 500 Unicode_Scalar_Values inclusive.
- **Whitespace_Delimited_Word**: A non-empty sequence of characters separated from adjacent sequences by one or more Unicode_Whitespace characters.

## Requirements

### Requirement 1: Unified Guest-Initiated Conversation

**User Story:** As a Guest, I want one familiar conversation with a discovered animal, so that learning and playful interaction happen without switching modes.

#### Acceptance Criteria

1. WHEN the Guest opens the Animal_Encounter for a Selected_Animal, THE Conversation_UI SHALL display exactly one chronological message list.
2. WHEN the Guest opens the Animal_Encounter for a Selected_Animal, THE Conversation_UI SHALL display exactly one Message_Composer.
3. WHILE the Unified_Conversation contains no accepted Guest_Message, THE Conversation_UI SHALL issue zero Chat_API requests.
4. WHEN the Conversation_UI accepts a Valid_Guest_Message, THE Conversation_UI SHALL append exactly one Guest_Message bubble to the Unified_Conversation.
5. WHEN the Conversation_UI accepts a Valid_Guest_Message, THE Conversation_UI SHALL issue exactly one Chat_API request for the accepted Guest_Message.
6. THE Conversation_UI SHALL provide the Message_Composer as the sole Content_Request_Control in the Animal_Encounter.
7. WHILE the viewport width is between 320 and 768 CSS pixels inclusive, THE Conversation_UI SHALL display the chronological message list and Message_Composer without content clipping or horizontal page scrolling.
8. IF the Guest proposes an invalid Guest_Message, THEN THE Conversation_UI SHALL issue zero Chat_API requests for the invalid Guest_Message.
9. IF the Chat_API request fails, THEN THE Conversation_UI SHALL retain exactly one bubble for the corresponding Guest_Message.
10. IF the Chat_API request fails, THEN THE Conversation_UI SHALL append no Animal_Message for the failed request.

### Requirement 2: Message Identity and Time

**User Story:** As a Guest, I want clear message ownership and timing, so that I can follow the conversation confidently.

#### Acceptance Criteria

1. WHEN the Conversation_UI displays a Guest_Message, THE Conversation_UI SHALL display the sender label `Guest` adjacent to the Guest_Message bubble.
2. WHEN the Conversation_UI displays an Animal_Message, THE Conversation_UI SHALL display the Selected_Animal's common name adjacent to the Animal_Message bubble.
3. WHEN the Conversation_UI appends a message, THE Conversation_UI SHALL display a Message_Timestamp adjacent to the message bubble.
4. WHEN the Conversation_UI formats a Message_Timestamp, THE Conversation_UI SHALL use Device_Local_Time for the corresponding message event.
5. WHEN the Conversation_UI receives an Animal_Message, THE Conversation_UI SHALL append the Animal_Message immediately after the corresponding Guest_Message and any associated transient status.
6. WHEN the Unified_Conversation gains a message, THE Conversation_UI SHALL make the newest message visible without manual scrolling.

### Requirement 3: Recent Per-Animal Conversation History

**User Story:** As a Guest, I want each animal to remember the recent conversation, so that follow-up questions retain context.

#### Acceptance Criteria

1. WHILE the Browser_Session remains active, THE Unified_Animal_Persona_Chat SHALL retain Conversation_History separately for each Selected_Animal in memory.
2. WHEN the Guest reopens an Animal_Encounter during the Browser_Session, THE Conversation_UI SHALL restore the Selected_Animal's Recent_Conversation_History in chronological order.
3. WHEN the Guest changes the Selected_Animal, THE Conversation_UI SHALL display only the Conversation_History associated with the new Selected_Animal.
4. WHEN the Guest opens an Animal_Encounter for a Selected_Animal with no Conversation_History, THE Conversation_UI SHALL display an empty chronological message list.
5. WHEN the Conversation_UI requests an Animal_Message, THE Conversation_UI SHALL send the Selected_Animal's Recent_Conversation_History to the Chat_API in chronological order.
6. WHEN appending a successful message causes a Conversation_History to exceed 12 total messages, THE Unified_Animal_Persona_Chat SHALL retain the latest 12 total messages as Recent_Conversation_History.
7. IF a Chat_API request fails, THEN THE Unified_Animal_Persona_Chat SHALL add zero Animal_Messages to Conversation_History for the failed request.
8. WHEN the browser page reloads or closes, THE Unified_Animal_Persona_Chat SHALL discard all Conversation_History.

### Requirement 4: Pending State, Typing, Duplicate-Send Control, and Retry

**User Story:** As a Guest, I want visible response progress and protected sending, so that repeated actions do not duplicate messages or requests.

#### Acceptance Criteria

1. WHEN the Conversation_UI accepts a Valid_Guest_Message, THE Conversation_UI SHALL enter Pending_Reply_State before processing any subsequent submission action.
2. WHILE the Conversation_UI is in Pending_Reply_State, THE Conversation_UI SHALL display exactly one Typing_Indicator.
3. WHILE the Conversation_UI is in Pending_Reply_State, THE Conversation_UI SHALL disable the Message_Composer submission control.
4. WHILE the Conversation_UI is in Pending_Reply_State, THE Conversation_UI SHALL prevent Message_Composer submission through keyboard, pointer, touch, or programmatic form submission.
5. IF the Guest repeats a submission action during Pending_Reply_State, THEN THE Conversation_UI SHALL issue zero additional Chat_API requests for the pending Guest_Message.
6. IF the Guest repeats a submission action during Pending_Reply_State, THEN THE Conversation_UI SHALL append zero additional Guest_Message bubbles for the pending Guest_Message.
7. WHEN the Chat_API request succeeds, THE Conversation_UI SHALL leave Pending_Reply_State.
8. WHEN the Chat_API request succeeds, THE Conversation_UI SHALL remove the Typing_Indicator and re-enable the Message_Composer.
9. IF the Chat_API request fails, THEN THE Conversation_UI SHALL leave Pending_Reply_State.
10. IF the Chat_API request fails, THEN THE Conversation_UI SHALL remove the Typing_Indicator and re-enable the Message_Composer.
11. IF the Chat_API request fails, THEN THE Conversation_UI SHALL display one Retry_Control for the retained Guest_Message.
12. WHEN the Guest activates the Retry_Control, THE Conversation_UI SHALL issue exactly one new Chat_API request for the retained Guest_Message.
13. WHEN the Guest activates the Retry_Control, THE Conversation_UI SHALL append zero additional Guest_Message bubbles for the retained Guest_Message.
14. WHEN the Guest activates the Retry_Control, THE Conversation_UI SHALL enter Pending_Reply_State before processing another retry or submission action.

### Requirement 5: Distinct, Concise, and Grounded Animal Persona Responses

**User Story:** As a Guest, I want each animal to speak with a recognizable and accurate personality, so that each encounter feels educational and distinct.

#### Acceptance Criteria

1. WHEN the Animal_Response_Service produces an Animal_Message, THE Animal_Response_Service SHALL use first-person singular voice for the Selected_Animal.
2. WHEN the Animal_Response_Service produces an Animal_Message, THE Animal_Response_Service SHALL avoid a speaker identity that contradicts the Selected_Animal's Animal_Record.
3. WHEN the Animal_Response_Service produces an Animal_Message, THE Animal_Response_Service SHALL apply stable Animal_Persona characteristics supported by the Selected_Animal's Animal_Record and Mandai_Grounding_Context.
4. WHEN the Animal_Response_Service produces an Animal_Message, THE Animal_Response_Service SHALL limit the Animal_Message to between 1 and 3 sentences inclusive.
5. WHEN the Animal_Response_Service produces an Animal_Message, THE Animal_Response_Service SHALL limit the Animal_Message to between 1 and 80 Whitespace_Delimited_Words inclusive.
6. WHEN the Animal_Response_Service includes a wildlife claim, THE Animal_Response_Service SHALL support the wildlife claim with the Selected_Animal's Animal_Record or Mandai_Grounding_Context.
7. WHEN the Animal_Response_Service references Mandai, THE Animal_Response_Service SHALL keep the reference Mandai_Grounded.
8. WHERE a Curiosity_Prompt fits the conversation context, THE Animal_Response_Service SHALL include no more than one Curiosity_Prompt in the Animal_Message.
9. WHEN the Animal_Response_Service receives Recent_Conversation_History, THE Animal_Response_Service SHALL answer the latest Guest_Message without contradicting the Recent_Conversation_History.

### Requirement 6: Shared Message and Animal Validation

**User Story:** As a Guest, I want invalid input handled consistently and safely, so that the conversation remains reliable and understandable.

#### Acceptance Criteria

1. WHEN the Guest proposes a Guest_Message, THE Conversation_UI SHALL apply Shared_Message_Normalization before validating the message length.
2. WHEN the Chat_API receives a proposed Guest_Message, THE API_Server SHALL apply Shared_Message_Normalization before validating the message length.
3. IF a proposed Guest_Message is not a string, THEN THE Conversation_UI SHALL display a validation message and issue zero Chat_API requests.
4. IF a proposed Guest_Message contains an Unpaired_Surrogate, THEN THE Conversation_UI SHALL display a validation message and issue zero Chat_API requests.
5. IF a Normalized_Message contains zero Unicode_Scalar_Values, THEN THE Conversation_UI SHALL display a validation message and issue zero Chat_API requests.
6. IF a Normalized_Message exceeds 500 Unicode_Scalar_Values, THEN THE Conversation_UI SHALL display a validation message and issue zero Chat_API requests.
7. IF the Chat_API receives a proposed Guest_Message that is not a string, THEN THE API_Server SHALL return HTTP status 400 with a Non_Sensitive_Validation_Error.
8. IF the Chat_API receives a proposed Guest_Message containing an Unpaired_Surrogate, THEN THE API_Server SHALL return HTTP status 400 with a Non_Sensitive_Validation_Error.
9. IF the Chat_API receives a Normalized_Message containing zero Unicode_Scalar_Values, THEN THE API_Server SHALL return HTTP status 400 with a Non_Sensitive_Validation_Error.
10. IF the Chat_API receives a Normalized_Message exceeding 500 Unicode_Scalar_Values, THEN THE API_Server SHALL return HTTP status 400 with a Non_Sensitive_Validation_Error.
11. IF the Chat_API receives an animal identifier without an exact match in the Animal_Catalog, THEN THE API_Server SHALL return HTTP status 400 with a Non_Sensitive_Validation_Error.
12. IF the Chat_API receives an invalid message or animal identifier, THEN THE API_Server SHALL invoke neither the Animal_Response_Service nor Bedrock_Claude.
13. WHEN the Chat_API accepts an animal identifier, THE Animal_Response_Service SHALL obtain the Animal_Record by exact identifier lookup in the Animal_Catalog.
14. WHEN the Conversation_UI displays Guest_Message, Animal_Message, validation, or error content, THE Conversation_UI SHALL render the content as literal text without executing embedded markup or script content.

### Requirement 7: Bedrock Claude and Deterministic Mock Fallback

**User Story:** As a product operator, I want reliable AI-backed conversation with an offline-safe fallback, so that demonstrations remain usable when model access is unavailable.

#### Acceptance Criteria

1. WHEN the Chat_API receives a valid conversation request while configured mock mode is disabled, THE Animal_Response_Service SHALL invoke Bedrock_Claude exactly once.
2. IF Bedrock_Claude returns an invocation error, reaches the configured invocation timeout, or returns an Unusable_Bedrock_Response, THEN THE Animal_Response_Service SHALL invoke the Deterministic_Mock_Fallback exactly once.
3. IF the Animal_Response_Service invokes the Deterministic_Mock_Fallback after a Bedrock_Claude failure, THEN THE Animal_Response_Service SHALL make zero additional Bedrock_Claude attempts for the request.
4. WHERE configured mock mode is enabled, THE Animal_Response_Service SHALL invoke the Deterministic_Mock_Fallback without invoking Bedrock_Claude or another external network service.
5. WHEN the Deterministic_Mock_Fallback receives identical Mock_Input, THE Deterministic_Mock_Fallback SHALL return identical Animal_Message text across repeated invocations and process restarts.
6. WHEN the Deterministic_Mock_Fallback produces an Animal_Message, THE Deterministic_Mock_Fallback SHALL satisfy the Animal_Persona, identity, sentence, word, wildlife-claim, Mandai-grounding, Curiosity_Prompt, and conversation-consistency constraints in Requirement 5.
7. WHEN the Chat_API returns an Animal_Message generated by Bedrock_Claude, THE Chat_API SHALL set response source metadata to exactly `bedrock`.
8. WHEN the Chat_API returns an Animal_Message generated by the Deterministic_Mock_Fallback, THE Chat_API SHALL set response source metadata to exactly `mock`.
9. THE API_Server SHALL keep Bedrock_Claude credentials outside browser-delivered content.

### Requirement 8: Retirement of Separate Fact and Quiz Interactions

**User Story:** As a Guest, I want one conversation path, so that animal interaction has no competing fact or quiz modes.

#### Acceptance Criteria

1. WHEN the Unified_Animal_Persona_Chat is available for a Selected_Animal, THE Animal_Encounter SHALL provide the Unified_Conversation as the only animal content interaction.
2. WHEN the Unified_Animal_Persona_Chat is available, THE Animal_Encounter SHALL display zero fact, quiz, or chat tabs.
3. WHEN the Unified_Animal_Persona_Chat is available, THE Animal_Encounter SHALL display zero quiz screens, quiz modes, multiple-choice options, quiz submission controls, quiz scores, or quiz result states.
4. IF a client requests `/api/quiz`, THEN THE API_Server SHALL return HTTP status 404.
5. IF a client requests `/api/quiz`, THEN THE API_Server SHALL mutate no application state and invoke neither the Animal_Response_Service nor Bedrock_Claude.
6. IF a client requests `/api/fact`, THEN THE API_Server SHALL return HTTP status 404.
7. IF a client requests `/api/fact`, THEN THE API_Server SHALL mutate no application state and invoke neither the Animal_Response_Service nor Bedrock_Claude.
8. WHEN the Guest requests a fact through a Valid_Guest_Message, THE Animal_Response_Service SHALL answer as an ordinary Animal_Message in the Unified_Conversation.
9. WHEN the Guest requests a playful challenge through a Valid_Guest_Message, THE Animal_Response_Service SHALL answer as ordinary open-ended chat content without multiple-choice options, quiz mode, scoring, or result state.

### Requirement 9: Automated Verification

**User Story:** As a developer, I want automated coverage of conversation behavior and boundaries, so that future changes can be verified without manual-only testing.

#### Acceptance Criteria

1. THE Unified_Animal_Persona_Chat SHALL include an independent frontend test proving that opening an Animal_Encounter sends no automatic greeting or Chat_API request.
2. THE Unified_Animal_Persona_Chat SHALL include independent frontend tests for blank, 1-Unicode_Scalar_Value, 500-Unicode_Scalar_Value, and 501-Unicode_Scalar_Value Guest_Messages.
3. THE Unified_Animal_Persona_Chat SHALL include an independent frontend test proving that repeated submission during Pending_Reply_State produces exactly one Guest_Message bubble and one Chat_API request.
4. THE Unified_Animal_Persona_Chat SHALL include independent frontend tests for Typing_Indicator creation and removal on success and failure.
5. THE Unified_Animal_Persona_Chat SHALL include independent frontend tests for adjacent sender labels and Device_Local_Time Message_Timestamps.
6. THE Unified_Animal_Persona_Chat SHALL include independent frontend tests for chronological restoration of the latest 12 total messages per Selected_Animal without cross-animal leakage.
7. THE Unified_Animal_Persona_Chat SHALL include independent frontend tests proving that retry sends one new request for the retained Guest_Message without adding a duplicate Guest_Message bubble.
8. THE Unified_Animal_Persona_Chat SHALL include API tests accepting 1-Unicode_Scalar_Value and 500-Unicode_Scalar_Value Normalized_Messages.
9. THE Unified_Animal_Persona_Chat SHALL include API tests rejecting non-string, blank, Unpaired_Surrogate, and 501-Unicode_Scalar_Value messages without invoking Bedrock_Claude.
10. THE Unified_Animal_Persona_Chat SHALL include an API test rejecting an animal identifier without an exact Animal_Catalog match without invoking Bedrock_Claude.
11. THE Unified_Animal_Persona_Chat SHALL include API tests for Bedrock_Claude error fallback, timeout fallback, Unusable_Bedrock_Response fallback, and zero retry attempts to Bedrock_Claude.
12. THE Unified_Animal_Persona_Chat SHALL include an API test proving identical Mock_Input produces identical Animal_Message text across isolated service starts.
13. THE Unified_Animal_Persona_Chat SHALL include API tests proving `/api/fact` and `/api/quiz` return HTTP status 404 without invoking Bedrock_Claude.
14. THE Unified_Animal_Persona_Chat SHALL include controlled persona tests for first-person singular voice, Selected_Animal identity, 1-to-3-sentence length, 1-to-80-word length, wildlife-claim grounding, and Mandai_Grounded context.
15. WHEN the documented automated test command runs, THE Unified_Animal_Persona_Chat SHALL execute the automated test suite once without entering watch mode.
16. WHILE the automated test suite runs, THE Unified_Animal_Persona_Chat SHALL use controlled substitutes instead of external network services or live Bedrock_Claude access.
17. WHEN every automated assertion passes, THE automated test command SHALL exit with process status zero.
18. IF any automated assertion fails, THEN THE automated test command SHALL exit with a nonzero process status.

### Requirement 10: Documentation

**User Story:** As a developer or workshop facilitator, I want current setup and demonstration instructions, so that I can operate and explain the Unified_Conversation accurately.

#### Acceptance Criteria

1. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL update the README with the ordered flow of opening a discovered animal, awaiting the Guest's first Valid_Guest_Message, sending the message, showing pending state, and displaying the Animal_Message.
2. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL update the README with Bedrock_Claude behavior when configured mock mode is disabled.
3. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL update the README with configured mock behavior and Bedrock_Claude error, timeout, and Unusable_Bedrock_Response fallback behavior.
4. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL define Mock_Input in the README as the exact animal identifier, Normalized_Message, and ordered Recent_Conversation_History.
5. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL provide a copyable one-shot non-watch automated test command in the README.
6. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL state in the README that separate fact and quiz user interfaces and APIs were removed.
7. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL state in the README that fact requests and playful open-ended challenges occur as free-form chat without quiz mode or multiple-choice interaction.
8. WHEN the Unified_Animal_Persona_Chat is delivered, THE Unified_Animal_Persona_Chat SHALL provide setup and startup instructions for Bedrock_Claude mode and configured mock mode in the README.

### Requirement 11: Existing Experience Compatibility

**User Story:** As a Guest, I want animal conversation improvements without disruption to the rest of Mandai Go, so that the established exploration journey remains familiar.

#### Acceptance Criteria

1. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's login behavior unchanged.
2. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's park selection behavior unchanged.
3. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's park map behavior unchanged.
4. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's GPS discovery behavior unchanged.
5. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's Demo Walk discovery behavior unchanged.
6. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's animal proximity and discovery behavior unchanged.
7. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's discovery persistence and discovery-count behavior unchanged.
8. THE Unified_Animal_Persona_Chat SHALL preserve the baseline application's wildlife journal behavior unchanged.
9. THE Unified_Animal_Persona_Chat SHALL include regression tests that compare the preserved behaviors in Acceptance Criteria 11.1 through 11.8 with the baseline application.

## Traceability Matrix

| Original Feature Goal or Detailed Refinement | Requirements |
|---|---|
| Replace separate fact, quiz, and chat tabs with exactly one mobile conversation | 1, 8 |
| Require the Guest to send the first valid message; exclude automatic greetings and pre-message API requests | 1, 9 |
| Produce exactly one Guest_Message bubble and one request per accepted message | 1, 4, 9 |
| Keep the Message_Composer as the only animal content-request control | 1, 8 |
| Avoid clipping and horizontal scrolling from 320 through 768 CSS pixels | 1 |
| Show adjacent sender identity, device-local hour/minute timestamps, reply ordering, and automatic newest-message visibility | 2 |
| Preserve separate in-memory per-animal history containing the latest 12 total messages | 3, 9 |
| Prevent cross-animal history leakage and discard history after reload or session end | 3, 9 |
| Show exactly one typing indicator and prevent duplicate sends while pending | 4, 9 |
| Make success, failure, and retry lifecycle unambiguous without duplicate Guest_Message bubbles | 1, 3, 4, 9 |
| Provide a stable first-person singular species persona without identity contradiction | 5, 7, 9 |
| Limit every Animal_Message to 1–3 sentences and 1–80 words | 5, 7, 9 |
| Keep wildlife claims and Mandai references supported by catalog or controlled context | 5, 7, 9 |
| Permit at most one context-relevant curiosity prompt or playful open-ended challenge | 5, 8 |
| Normalize with NFC, trim Unicode whitespace, and count Unicode scalar values consistently | 6, 9 |
| Reject non-string, blank, unpaired-surrogate, oversized, and inexact animal inputs without service or Bedrock invocation | 6, 9 |
| Return non-sensitive errors and render all displayed content as literal text | 6 |
| Invoke Bedrock once, fall back once on invocation failure, timeout, or unusable output, and make no second Bedrock attempt | 7, 9 |
| Keep configured mock mode network-free and deterministic across invocations and process restarts | 7, 9, 10 |
| Restrict response source metadata to exactly `bedrock` or `mock` and keep credentials server-only | 7 |
| Exclude fact/quiz/chat tabs, quiz screens and state, multiple-choice interaction, and separate fact/quiz APIs | Scope Boundaries, 8 |
| Handle fact requests and playful challenges as ordinary free-form, non-multiple-choice chat | 5, 8, 10 |
| Verify frontend, API, persona, deterministic fallback, endpoint retirement, and retry behavior independently | 9 |
| Run tests once without watch mode, live network, or live Bedrock and report proper process status | 9, 10 |
| Document guest-first flow, Bedrock and fallback behavior, deterministic inputs, test command, removals, and both startup modes | 10 |
| Preserve login, parks, maps, GPS, Demo Walk, proximity, discovery, counts, persistence, and journal behavior without new out-of-scope specifics | Scope Boundaries, 11 |
| Retain all explicit feature exclusions | Scope Boundaries, 8, 11 |
