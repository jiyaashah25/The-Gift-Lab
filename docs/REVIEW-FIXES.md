# Review fixes

This log records the fixes made after the project review.

## Tests
- Backend: 617 of 617 pass on a clean clone with no `.env` (was 601 of 610).
- Frontend: production build succeeds; 94 of 94 specs pass after the sharing change.
- Frontend: production build succeeds; 94 of 94 specs across 15 files pass.

## Behaviour fixes
- **Broader-suggestion leak** (`matchingEngine.js`, `scoreAndRankProducts`): when `allowBroaderSuggestions`
  was on and a product had no interest match and no AI support, the product was returned as a strict result
  with an interest score of 0. Such products are now fallback candidates only, so strict results always match
  a selected interest, or AI support in broader mode.
- **Prompt injection, second Gemini prompt** (`geminiService.js`): recipient notes in the candidate-ranking
  prompt are now sanitised and wrapped in the same `<recipient_notes>` delimiter as the interpreter prompt.
- **Malformed auth tokens** (`authMiddleware.js`): tokens that are not three JWT segments are rejected with
  401 before any call to Firebase.

## Test corrections
- `zeroResultsFallbackaRegression.test.js`: fallback is opt-in by design, so these tests now enable
  `allowBroaderSuggestions` explicitly.
- `matchingEngine.test.js`: the "Paperback Book" fixture is categorised as a book, and the keyword-only
  path is tested with no interest tags.
- `adultOptInGate.test.js`: the partner's interests include the adult products' category, so the test checks
  what its title says.
- `api.test.js`: the invalid-token assertion states its precondition. Without Firebase credentials the correct
  response is 503 `FIREBASE_NOT_CONFIGURED`, not 401.

## Shared gift lists (owner-controlled)
- Saved lists are private by default. Sharing is an explicit owner action: `POST /api/gifts/search-history/:id/share`.
- A share lasts 30 days (`backend/src/services/sharing/shareRules.js`), then expires automatically.
- `DELETE /api/gifts/search-history/:id/share` stops sharing immediately.
- `GET /api/gifts/shared/:id` returns 404 unless the list has an active share. Expired and never-shared lists look the same from outside.
- Behaviour change: links created before this change no longer work, because those lists have no share.
- The frontend share button creates the share before it copies the link (`recommendations.ts`, `api.service.ts`).
- New tests in `backend/tests/sharing.test.js`.

## Logging
- Added `backend/src/utils/logger.js`: levelled logger, configured by `LOG_LEVEL` (default `info`, or `warn` under tests).
- Runtime server code now uses the logger instead of `console` (controllers, middleware, services, `server.js`).
- CLI scripts in `backend/src/scripts/` still print to the console on purpose: they produce report output.
- New tests in `backend/tests/logger.test.js`.

## Housekeeping
- Removed duplicate `services/products/products/productRelevance.js` (identical to the live module; unused).
- Removed build output, OS metadata and editor swap files from the submission.
- Added the three Serper variables to `render.yaml`.

## Open items (need a decision or manual action)
- Romantic mode conflict: `romanticPicksGrouping.test.js` pins the contract "romantic intent affects tone, not interest
  eligibility", but `matchingEngine.js` (around lines 914-935) deliberately admits trusted romantic products outside the
  selected interests in romantic mode. One of them has to change. The prompt wording was left alone for this reason.
- Rotate all credentials that were previously in `backend/.env` and `backend/serviceAccountKey.json`.