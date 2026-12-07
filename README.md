# The Gift Lab — AI Personalized Gift Finder

The Gift Lab is a full-stack AI-powered personalized gift recommendation platform built with **Angular 22**, **Tailwind CSS**, **Node.js + Express**, **Google Gemini AI**, and **Firebase (Authentication + Cloud Firestore)**.

---

## Architecture Overview

```text
Angular Frontend (Vercel)
   │  HTTPS REST + Firebase ID Token (Bearer)
   ▼
Node.js + Express Backend (Render)
   ├─ Firebase Admin SDK (ID Token Verification + Firestore)
   ├─ Zod Input Validation & Sanitization
   ├─ Gemini AI Service (Structured JSON search intelligence)
   ├─ Product Discovery Service
   │     ├─ Shopify Storefront Feed Adapter (free live feeds, 15-min TTL cache)
   │     ├─ Amazon Creators / PA-API Adapter (optional credentials)
   │     ├─ Flipkart Affiliate Adapter (optional credentials)
   │     └─ Verified Firestore Curated Catalogue (per-interest fallback, 61 seeded items)
   ├─ Product Normalization, Host Allowlist, Deduplication & Budget Filtering
   └─ Custom Weighted Matching Engine (40% Interest / 25% Personality / 20% Occasion / 15% Budget)
```

> **AI & Product Integrity Rule:** Gemini generates search categories, product types, keywords, and reasoning only. It never invents fictional products, prices, illustrations, or links. All product cards display genuine product photography (`placeholder.svg` neutral fallback when unavailable) and link directly to verified merchant product listings.

---

## Supported Indian Marketplaces

### 1. Live Storefront Feeds (Free, Zero API Key)
`shopifyStorefrontAdapter.js` fetches, normalizes, and caches (15-minute TTL) live storefront `/products.json` feeds with verified INR pricing and product images:
- **Chumbak**, **GIVA**, **boAt**, **Crossword**, **Ugaoo**, **Heads Up For Tails**, **Vahdam**, **Blue Tokai**, **Sleepy Owl**, **Snitch**, **Mokobara**, **Bombay Shaving Company**, **Mamaearth**

### 2. Curated Firestore Catalogue & Gated Affiliate APIs
- **Seeded Verified Listings (`curatedCatalogueData.js` / Firestore `gifts`):** 61 verified products across **Amazon**, **Flipkart**, **Nykaa**, **Chumbak**, **GIVA**, **boAt**, **Crossword**, **Ugaoo**, and **Heads Up For Tails**, supplementing any selected interest that has fewer than 4 live storefront matches.
- **Full Allowlisted Store Support (URL validation, Wishlist saves, Dynamic Filters & Merchant Badges):** **Amazon**, **Flipkart**, **Myntra**, **Nykaa**, **Ajio**, **Croma**, **Decathlon**, **Tata CLiQ**, **Ferns N Petals**, **IGP**, **Chumbak**, **boAt**, **GIVA**, **Crossword**, **Hamleys**, **Pepperfry**, **Ugaoo**, **Vahdam**, **Heads Up For Tails**, **LEGO**, **Meesho**, **Westside**, **H&M**, **Tira**, **Savana**, **Blue Tokai**, **Sleepy Owl**, **Snitch**, **Mokobara**, **Bombay Shaving Company**, and **Mamaearth**.

---

## Project Structure

```text
TheGiftLab/
├─ frontend/                     # Angular 22 + Tailwind CSS v4 SPA
│  ├─ public/assets/gifts/       # Neutral fallback image placeholder (placeholder.svg) & gift assets
│  ├─ src/app/
│  │  ├─ core/                   # AuthService, ApiService, GiftStateService, guards, interceptor, models
│  │  ├─ shared/components/      # Navbar, Footer, ToastContainer, ConfirmDialog, ProductCard
│  │  └─ features/               # landing, authentication, dashboard, gift-quiz, recommendations,
│  │                             # wishlist, shared-plans, occasions, gift-cards
│  ├─ src/environments/          # environment.ts (dev) & environment.prod.ts (prod)
│  └─ vercel.json                # SPA routing rewrite for Vercel
├─ backend/                      # Node.js + Express REST API
│  ├─ src/config/                # env.js, firebaseAdmin.js
│  ├─ src/middleware/            # authMiddleware, validateMiddleware, errorMiddleware
│  ├─ src/models/                # Zod schemas (validated against SUPPORTED_MERCHANTS)
│  ├─ src/services/
│  │  ├─ gemini/                 # Structured JSON preference interpreter
│  │  ├─ products/               # shopifyStorefrontAdapter, amazonAdapter, flipkartAdapter,
│  │  │                          # firestoreCatalogueService, curatedCatalogueData, productNormalizer
│  │  ├─ matching/               # 40/25/20/15 weighted scoring engine
│  │  └─ reminders/              # Scheduled occasion reminder dispatcher
│  ├─ src/controllers/           # Route controllers
│  ├─ src/routes/                # Express route modules
│  └─ tests/                     # Node unit & API tests (matching, normalizer, Shopify adapter, multi-store, API)
├─ .github/workflows/            # Daily external cron job for occasion reminders
├─ firestore.rules               # Cloud Firestore security rules
├─ firestore.indexes.json        # Composite Firestore indexes
└─ render.yaml                   # Render backend deployment blueprint
```

---

## Setup & Credentials Guide

### 1. Firebase Setup (Required)
1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com/).
2. Enable **Authentication** → **Sign-in method** → enable **Email/Password** and **Google**.
3. Create a **Cloud Firestore** database and deploy `firestore.rules` and `firestore.indexes.json` using Firebase CLI (`firebase deploy --only firestore`).
4. **Frontend config:** Register a Web App in Firebase Project Settings and paste the public client keys into:
   - `frontend/src/environments/environment.ts`
   - `frontend/src/environments/environment.prod.ts`
5. **Backend config:** Generate a Service Account key in Firebase Project Settings → Service Accounts, and populate `backend/.env` (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` or `FIREBASE_SERVICE_ACCOUNT_PATH`).

### 2. Google Gemini API (Required for AI Intelligence)
1. Create an API key in [Google AI Studio](https://aistudio.google.com/).
2. Set `GEMINI_API_KEY` in `backend/.env`. (Never place it in `frontend/`).

### 3. Live Store & Affiliate APIs
- **Shopify Storefront Feeds:** Enabled out of the box with zero API keys required (`shopifyStorefrontFeedsEnabled: true` on `GET /api/health`).
- **Amazon Creators / PA-API (Optional):** Requires an approved Amazon Associates account with active qualifying sales to generate `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY`, and `AMAZON_PARTNER_TAG`.
- **Flipkart Affiliate API (Optional):** Requires an approved Flipkart Affiliate account (`FLIPKART_AFFILIATE_ID`, `FLIPKART_AFFILIATE_TOKEN`).
- When optional Amazon/Flipkart credentials are unconfigured, the backend combines live Shopify storefront feeds with the verified curated Firestore catalogue (`gifts` collection) and displays accurate source labels in the UI.

---

## Running Locally

### Backend
```bash
cd backend
cp .env.example .env    # Fill in Firebase Admin & Gemini keys
npm install
npm run seed            # Seed 61 verified multi-store products into Firestore 'gifts'
npm run dev             # Starts Express on http://localhost:5000 (or PORT env var)
npm test                # Runs unit & API tests
```

### Frontend
```bash
cd frontend
npm install
npm start               # Starts Angular dev server on http://localhost:4200
npm run build           # Production build check (dist/TheGiftLab)
npx ng test --watch=false
```

---

## Deployment

### Backend on Render
1. Connect your GitHub repository to Render using `render.yaml` (or set Root Directory to `backend`, Build Command `npm install`, Start Command `npm start`).
2. Add environment variables: `FRONTEND_URL`, `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `REMINDER_CRON_SECRET`.
3. Note: Render free tier instances sleep when inactive; the frontend automatically shows a friendly cold-start notice if a request takes >3.5s.

### Frontend on Vercel
1. Connect the repository to Vercel with Root Directory set to `frontend`.
2. Build Command: `npm run build` | Output Directory: `dist/TheGiftLab/browser`.
3. Update `frontend/src/environments/environment.prod.ts` with your Render backend URL and Firebase web config before deploying.

### Production Occasion Reminders
Configure GitHub Actions secrets `BACKEND_API_URL` and `REMINDER_CRON_SECRET` so `.github/workflows/reminders-cron.yml` triggers `POST /api/reminders/dispatch` daily without relying on volatile in-memory timers.