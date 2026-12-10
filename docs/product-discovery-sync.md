# Product Discovery Sync (SerpApi Google Shopping)

Discovers gift products from Google Shopping results in India via SerpApi, validates them, and saves accepted products to the existing `gifts` Firestore collection. The recommendation engine already reads that collection, so discovered products become available without manual catalogue edits.

## What is stored and what is not

- Accepted products are written with `source: "serpapi-google-shopping"` and `isDiscovered: true`, so they are always distinguishable from curated products.
- `priceStatus` is always `indicative`. Fetched prices are never marked verified.
- Only results with a direct, allowlisted merchant product link and an explicit INR price are accepted. Google shopping pages are not merchant links and are rejected.
- Curated products are never modified or deleted. A discovered product that duplicates a curated product is skipped.
- Interest tags come from the query category only. Relationship, occasion, personality and romantic/intimate tags are never assigned by the sync.

## 1. Environment variables

Set these in `backend/.env` locally and in Render's dashboard for production. Never commit real values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SERPAPI_API_KEY` | Yes, for syncing | SerpApi key. Used only server-side. |
| `SERPAPI_DAILY_SEARCH_LIMIT` | No (default 4) | Maximum SerpApi searches per India day across all runs. |
| `SERPAPI_MAX_SEARCHES_PER_RUN` | No (default 4) | Maximum searches in one run, including retries. |
| `SERPAPI_MAX_LOOKUPS_PER_RUN` | No (default 1) | Product-detail lookups per run, taken from the same per-run cap. Lookups only resolve approved merchant offers. |
| `PRODUCT_SYNC_SECRET` | Yes, for the endpoint | Shared secret sent in the `x-product-sync-secret` header. |

Generate a secret with:

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

## 2. Render deployment

`render.yaml` already lists these variables with `sync: false`, so set the values in the Render dashboard for `the-gift-lab-api`: `SERPAPI_API_KEY` and `PRODUCT_SYNC_SECRET`. The limits have defaults of 4 and can be changed there.

Scheduling uses GitHub Actions, following the existing reminder workflow. Render's free web services can sleep, so an in-process timer is not reliable. The workflow `.github/workflows/product-sync-cron.yml` runs daily at 09:30 IST and calls the endpoint.

Add these GitHub Actions repository secrets under Settings > Secrets and variables > Actions:

- `BACKEND_API_URL`: the Render service URL, for example `https://the-gift-lab-api.onrender.com/api`
- `PRODUCT_SYNC_SECRET`: the same value as on Render

If you prefer Render Cron Jobs instead, create a cron job with the schedule `30 4 * * *` (UTC) and the command:

    curl -fsS -X POST "$BACKEND_URL/api/product-sync/run" -H "x-product-sync-secret: $PRODUCT_SYNC_SECRET" -H "x-sync-trigger: scheduled"

Set `BACKEND_URL` and `PRODUCT_SYNC_SECRET` as environment variables on the cron job.

## 3. Running a manual sync safely

Export the secret in your shell so it is not typed into the command line history:

    export PRODUCT_SYNC_SECRET='<value from Render>'
    curl -sS -X POST "https://the-gift-lab-api.onrender.com/api/product-sync/run" -H "x-product-sync-secret: $PRODUCT_SYNC_SECRET"

Responses:

- `200` with a summary: the run finished. Check `status` (`completed`, `partial`, or `skipped`).
- `409 SYNC_ALREADY_RUNNING`: another run holds the lock. Wait and retry.
- `429 SERPAPI_DAILY_SEARCH_LIMIT_REACHED`: today's allowance is used. Retry after the India day resets.
- `401`: wrong or missing secret. `503`: `PRODUCT_SYNC_SECRET` is not set on the server.

Manual runs share the same daily allowance as scheduled runs, so a manual run can use up today's quota.

To check usage without running a search:

    curl -sS "https://the-gift-lab-api.onrender.com/api/product-sync/status" -H "x-product-sync-secret: $PRODUCT_SYNC_SECRET"

## 4. Inspecting sync logs

Each run logs one JSON line. In the Render service logs, filter for:

- `product_sync_completed`: counts for `searchesAttempted`, `productsDiscovered`, `accepted`, `created`, `updated`, `unchanged`, `skipped`, and `rejected` (by reason).
- `product_sync_search_failed`: a single SerpApi query failed, with its error kind.
- `product_sync_failed`: the run aborted.

API keys never appear in logs or responses.

## 5. Verifying products in Firestore

In the Firebase console, open the `gifts` collection and filter `source == serpapi-google-shopping`. Each document has `discoveredAt`, `lastFetchedAt`, `priceStatus: indicative`, and `merchant`.

The `productSyncState` collection holds:

- `serpapi-quota`: the current India date, `searchesUsed`, and the rotation `cursor`.
- `last-run`: the summary of the most recent run.
- `sync-lock`: exists only while a run is active.

## 6. Testing recommendations with discovered products

Discovered products carry only interest tags, so they match occasion or relationship requests only when they also carry reviewed occasion and relationship tags. Without those tags, the existing gifting-context check holds them back, by design.

To test that a discovered product reaches recommendations, add reviewed `occasionTags` and `relationshipTags` to the document in Firestore, then request a recommendation with a matching interest and occasion. Automated tests for this are in `backend/tests/productDiscoverySync.test.js`.

## 7. Quota planning

The query plan has 36 searches, covering all 18 listed categories with two queries each. At 4 searches per day, one full rotation takes about 9 days. Four searches a day is about 120 a month, within a 250-search monthly plan. Confirm your SerpApi plan's limit before raising `SERPAPI_DAILY_SEARCH_LIMIT`.

## 8. Running tests

From `backend/`:

    npm test

The discovery tests use mocked SerpApi responses and an in-memory Firestore fake. They consume no SerpApi credits and do not touch the real database.