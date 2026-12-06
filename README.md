# SnapQR (snp-photo) — Multi-Tenant Event Photography SaaS

SnapQR (`snp-photo`) is a full-stack multi-tenant SaaS administration, subscription billing, payment verification, and event QR photo delivery platform with English and Somali localization.

## Architecture Overview
- **Frontend**: React 19, TypeScript, Tailwind CSS v4
- **Backend**: Express + TypeScript (`server.ts`)
- **Database**: Cloud SQL PostgreSQL managed via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`)
- **Authentication**: Firebase Authentication (Google Sign-In) verified server-side via `firebase-admin`
- **QR Generation**: `qrcode` library generating event & participant gallery QR tokens
- **Multi-Tenant Isolation**: Server-side `photographerId` scoping on every query/mutation + PostgreSQL RLS policy definitions in `docs/multi-tenant-rls.sql`

## Environment Variables
See `.env.example` for optional runtime secrets:
- `GEMINI_API_KEY` — Gemini API secret (injected in AI Studio)
- `APP_URL` — Public application base URL (injected in AI Studio)
- `STRIPE_SECRET_KEY` — Optional server-side Stripe secret key for online checkout sessions
- `STRIPE_WEBHOOK_SECRET` — Optional Stripe webhook signing secret (`Stripe-Signature` HMAC-SHA256 verification)
- `SUPER_ADMIN_EMAILS` — Comma-separated emails granted `super_admin` access on first sign-in

Cloud SQL connection variables (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) are provisioned automatically by Cloud SQL in AI Studio.

## Payment Verification Flow
1. **Manual Payment (EVC Plus / Zaad / Bank Transfer)**:
   - Photographers view admin-configured instructions, submit their transaction reference and proof note.
   - Payments start as `pending`. Super Admin reviews and approves/rejects in **Manual Payment Verification**.
   - Subscriptions activate and accounts reactivate **only after verified Super Admin approval**.
2. **Online Payment (Stripe)**:
   - Requires `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` configured on the server.
   - Checkout sessions are created server-side; subscriptions activate exclusively via `POST /api/webhooks/stripe` with HMAC-SHA256 signature verification and `external_event_id` idempotency to prevent duplicate processing.

## Running Locally
1. Install dependencies: `npm install`
2. Push schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts`
3. Start development server: `npm run dev`
