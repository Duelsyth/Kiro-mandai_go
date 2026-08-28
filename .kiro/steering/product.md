# Product Steering

## Product
Mandai Go is a mobile-first park exploration demo for Mandai Wildlife Parks. Guests log in, choose a park, follow a bounded map, discover virtual animals through GPS or Demo Walk, and collect them in a park journal.

## Conversation principle
After discovery, the selected animal is presented as one familiar WhatsApp/Telegram-style conversation. The guest always sends the first message. The interface must not auto-greet, auto-call the chat API, or expose separate fact, quiz, chat, multiple-choice, scoring, or content-request modes.

## Persona experience
Each catalog animal has a distinct nickname, temperament, voice, and controlled species facts. Replies stay in first person, scientifically grounded, brief, safe, and suitable for a Mandai guest. Curiosity questions and playful open-ended challenges can arise naturally as dialogue, never as a quiz UI.

## Preserved experience
Do not redesign login, park selection, park bounds, maps, GPS proximity, Demo Walk, discovery radius, discovered-animal persistence, score counts, or the wildlife journal.

## Explicit exclusions
- No conversation persistence across page reloads
- No user-to-user messaging
- No audio, image, or attachment messages
- No multiple choice, scoring, quiz endpoint, or separate AI tabs
- No client-controlled persona or grounding data
