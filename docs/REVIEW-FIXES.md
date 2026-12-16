# Review fixes

This log records the fixes made after the project review.

## Tests
- Backend: 613 of 613 pass on a clean clone with no `.env` (was 601 of 610).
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
- Rotate all credentials that were previously in `backend/.env` and `backend/serviceAccountKey.json`.
- `batch3-romantic-picks.patch` is corrupt and describes romantic-mode wording that is not yet in the code.
  It has been removed from this submission and needs a decision before it is re-applied.
- Shared gift lists have no owner-controlled sharing flag or expiry.