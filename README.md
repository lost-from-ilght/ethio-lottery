# Ethio Lottery — Telegram Mini App & Admin Platform

A production-ready Telegram Mini App Lottery Platform and Admin Web Dashboard built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma (PostgreSQL)**, **Redis (ioredis)**, and **grammY (Telegram Bot API)**.

## Key Features

- **Telegram Mini App Auth:** Client-only `@telegram-apps/sdk-react` provider (`ssr: false`) sending raw `initData` in `Authorization: tma ...`, verified server-side via HMAC-SHA256. Includes `DEV_MOCK_USER=true` fallback for local browser testing.
- **Redis Concurrency Control:** Atomic 10-minute number locks (`SET pool:{poolId}:num:{number} {userId} EX 600 NX`), extended to 30 minutes on receipt upload, with automatic expired-lock cleanup.
- **4-Stage Payment Verification (`/lib/verifier.ts`):**
  1. QR code scan (`sharp` + `jsqr`)
  2. OCR fallback (`tesseract.js` for CBE `FT...` and Telebirr references)
  3. Duplicate `txRef` check in PostgreSQL + modular receipt lookup (Verify.ET/Check.et API or direct CBE receipt fallback)
  4. Manual admin fallback with Telegram group inline `[Approve]` / `[Reject]` buttons + Admin Dashboard queue
- **Player Mini App (`/`):** Hero banner, active multi-prize lotteries, `10 ETB — Win 25,000 ETB` Quick Play strip, interactive 1–100/200/300 number picker (`/pool/[id]`), `My Tickets` (`/tickets`), and `Results` (`/results`).
- **Admin Dashboard (`/admin`):** Verification Queue (with zoomable receipts), Pools Manager, Draw Sheet CSV/Telegram Exporter & Winner Publisher, and Overview Stats.

---

## Local Setup

### 1. Build & Start Local Database Image (PostgreSQL + Redis)
The repository includes a custom local PostgreSQL image in `docker/postgres/Dockerfile` (`ethio-lottery-db:local`) and a pre-configured `.env` pointing to it:
```bash
npm run db:up
```
(Or `docker compose up -d --build`)

### 2. Localization (Amharic Default + English)
All UI strings in the Player Mini App, Admin Dashboard, and Telegram Bot are localized in `src/lib/i18n/translations.ts` using `useTranslation()` (`t.*`). Amharic (`am`) is the default locale (`NEXT_PUBLIC_DEFAULT_LOCALE="am"`), and users can toggle `አማ | EN` in the header.

### 3. Install Dependencies, Migrate & Seed Database
```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
```

### 4. Run the Development Server
```bash
npm run dev
```

- **Player Mini App:** `http://localhost:3000`
- **Admin Dashboard:** `http://localhost:3000/admin`

---

## Telegram Bot Webhook Setup (Production / Tunnel)

1. Expose your app over HTTPS (e.g., via `ngrok` or production domain).
2. Set `NEXT_PUBLIC_APP_URL` and `MINI_APP_URL` in `.env` to your HTTPS URL.
3. Register the webhook with Telegram:
```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://your-domain.com/api/bot"}'
```

## Quick Play Automated Draw Endpoint

Trigger automated draws for full `QUICK_PLAY` pools via cron:
```bash
curl -X POST "https://your-domain.com/api/cron/quick-play-draw" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

---

## Production Deployment (Render & Vercel)

### Option A: Deploy Full Stack on Render (Recommended for Persistent Receipt Uploads)
1. Push this repository to GitHub (`lost-from-ilght/ethio-lottery`).
2. In Render Dashboard, click **New → Blueprint** and select this repository.
3. Render reads `render.yaml` and provisions:
   - `ethio-lottery-db` (PostgreSQL)
   - `ethio-lottery-redis` (Redis)
   - `ethio-lottery-web` (Next.js app + grammY bot with 1 GB persistent disk at `public/uploads`)
4. Fill in the `sync: false` environment variables (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_APP_URL`, `MINI_APP_URL`, `RECEIVER_*`).

### Option B: Hybrid (Render PostgreSQL + Redis + Vercel Frontend/API)
1. Provision `ethio-lottery-db` and `ethio-lottery-redis` on Render (copy their **External** connection strings).
2. Import the GitHub repo in **Vercel** (`vercel.json` is pre-configured with 60s timeout for OCR verification and a cron job for Quick Play draws).
3. Add all environment variables from `.env.example` in Vercel Project Settings (make sure `DEV_MOCK_USER="false"`).
4. Run `npx prisma migrate deploy && npm run db:seed` against your production `DATABASE_URL`.
5. Register your Telegram bot webhook pointing to `https://your-app.vercel.app/api/bot`.
