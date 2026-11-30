# Axon

*A patient-controlled clinical reasoning timeline that turns fragmented consultations, prescriptions, and lab reports into a 60-second doctor handoff.*

**Your doctor's reasoning, remembered.**

> **Prototype notice:** Axon is not a medical device and does not provide diagnosis or treatment advice. It is not for emergencies. AI-generated summaries can be incomplete or incorrect; check them with a qualified clinician. A free-tier cost target depends on provider quotas and availability and is not guaranteed.

## The problem

Patients often become the memory bridge between disconnected doctors. Doctor 1 may transfer or be unavailable. Doctor 2 may only see a paper prescription, without knowing **why** Doctor 1 chose that medicine, which alternatives were considered, or what warning signs were discussed.

In busy Indian outpatient settings, a short visit—often designed around a 2–6 minute window—can include a fast verbal explanation in English, Hindi, or Hinglish. Important details are easy to forget within days. That documentation gap can mean repeated tests, conflicting prescriptions, and patients having to reconstruct their own medical history from memory.

Axon is designed around that patient-held context: what was said, what was written, what changed later, and why.

## The solution plan

Axon's pillars are:

- **Consented live recording + 60-second debrief fallback:** ask the clinician for permission before recording; if they decline, capture a brief post-visit debrief instead.
- **Real-time five-pillar reasoning nudges:** diagnosis, alternatives considered, medication rationale, recovery timeline, and red flags.
- **Multimodal prescription, lab, and bill fusion:** combine consultation context with uploaded prescription, lab-report, doctor-note, and pharmacy-bill extracts.
- **Dual-mode output:** a concise **Doctor Brief (60s)** for the next clinician and **My Plain Summary** for the patient.
- **Direct phone handoff with grounded voice Q&A:** share a concise brief and ask questions grounded only in saved clinical sources.
- **Automatic “Revised with reason” timeline updates:** keep medication and follow-up changes attributable to a visit, document, or patient update.
- **Judge Demo Mode:** a seeded, offline-capable, three-case walkthrough that runs without Google OAuth.

### Closed-Loop Clinical Workflow

```mermaid
flowchart TD
    A["Patient opens a health event"] --> B{"Consent gate"}
    B -->|"Clinician agrees"| C["Dual-layer Hinglish ASR<br/>Browser speech recognition + Groq Whisper"]
    B -->|"Clinician declines"| D["60-second post-visit debrief"]
    C --> E["Five-pillar reasoning nudges<br/>Diagnosis · Differentials · Medication rationale · Recovery · Red flags"]
    D --> E
    E --> F["Multimodal Rx / lab / bill vision fusion"]
    F --> G["Client-encrypted audio and original documents<br/>Private storage + structured clinical timeline"]
    G --> H["Doctor 2: 60-second brief"]
    H --> I["Grounded voice Q and A"]
    H --> J["Live revision with reason"]
    I --> J
    J --> K["Updated medication and follow-up timeline"]
    K --> H
```

### $0 Free-Tier Architecture

```mermaid
flowchart LR
    A["Next.js 16 App Router PWA"] <-->|"Browser session and encrypted payloads"| B["Next.js API Routes"]
    A <-->|"AES-GCM keys stay in browser"| C["WebCrypto AES-GCM"]
    A <-->|"Demo cache and offline reads"| D["Dexie / IndexedDB"]
    B <-->|"Audio transcription"| E["Groq<br/>whisper-large-v3-turbo"]
    B <-->|"Reasoning, extraction, and grounded Q&A"| F["Google AI Studio<br/>gemini-3.5-flash"]
    A <-->|"Auth, owner-scoped reads"| G["Supabase Auth"]
    B <-->|"RLS-protected records and vector search"| H["Supabase Postgres + pgvector"]
    A <-->|"Encrypted originals"| I["Supabase Private Storage<br/>clinical-vault"]
```

## Judge demo flow

1. Open `/` and confirm the **Judge Demo Mode** badge.
2. Tap **LAUNCH LIVE DEMO** to open `/dashboard`.
3. Verify the three seeded cases: Right Eye Infection, Subclinical Hypothyroidism, and Left Ankle Ligament Sprain.
4. Open **Right Eye Infection → Doctor Handoff & Q&A**.
5. Ask a grounded question such as “Did he use any drops earlier?”
6. Ask an unrecorded question such as “Does he have diabetes?” The answer must be “Not recorded in previous visits or uploaded reports.”
7. State or type “Stop Moxifloxacin, start Refresh Tears QID because of dryness.” The handoff updates live with **Revised with reason**.
8. Enable Offline mode in DevTools and reload; the cached handoff and allergies still load from IndexedDB.
9. Tap **Exit Doctor Mode → Confirm & Exit** to return to `/dashboard`.
10. Tap **Reset Demo Data** to restore the original three cases.

## Demo configuration

`src/lib/demo-config.ts` controls demo behavior:

```ts
export const DEMO_MODE = true;
export const DEMO_USER_ID = "00000000-0000-0000-0000-00000000d3m0";
export const DEMO_USER_NAME = "Suraj";
```

`DEMO_USER_ID` is intentionally not a valid UUID. It is an opaque Dexie-only key and must not be used as a real Supabase user id.

While `DEMO_MODE` is `true`, pages load through `src/lib/data-store.ts` from Dexie. Production auth blocks are commented with `[PROD_AUTH]` and `[PROD_AUTH_START]`/`[PROD_AUTH_END]` markers in the landing page, sign-in button, event pages, API routes, and Supabase middleware.

## Docs and repository files

- [`docs/01_PRODUCT_AND_UI_UX_SPEC.txt`](./docs/01_PRODUCT_AND_UI_UX_SPEC.txt)
- [`docs/02_TECHNICAL_ARCHITECTURE_AND_CODEBASE_PLAN.txt`](./docs/02_TECHNICAL_ARCHITECTURE_AND_CODEBASE_PLAN.txt)
- [`axon_deployment_guide.txt`](./axon_deployment_guide.txt)
- [`LICENSE`](./LICENSE) — MIT License, Copyright 2026 Suraj Kunwar / Axon Contributors
- [`CONTRIBUTING.md`](./CONTRIBUTING.md)

## Privacy notes

- Original audio and uploaded document blobs are encrypted in the browser with WebCrypto AES-GCM before being stored in the private `clinical-vault` bucket.
- The browser encryption key is stored in the user's browser local storage. Axon includes a one-time migration to the `axon_vault_key_<userId>` key name so existing browser-held keys continue to decrypt previously saved files.
- Encrypted transcript payloads and structured clinical data are stored in Supabase tables protected by row-level security. Structured AI extracts and reasoning graphs are not end-to-end encrypted by the browser.
- Audio, transcripts, or document content may be sent to Groq or Google AI Studio for requested processing. Review those providers' terms and configure keys and accounts accordingly.
- In Demo Mode, all seeded data remains in the browser's IndexedDB. Do not enter real clinical data into the demo.

## Local setup

### 1. Clone and install

```bash
git clone <repository-url> axon
cd axon
npm install
```

Use Node.js 20.9 or newer.

### 2. Run in Judge Demo Mode

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No Supabase project is required for the seeded demo flow. Provider-backed AI features require their respective keys.

### 3. Configure production services

Create a Supabase project and enable Google as an OAuth provider. Set the site URL and redirect allow list to include `http://localhost:3000/auth/callback` and your production callback.

Run the migrations in order:

- [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
- [`supabase/migrations/002_clinical_context.sql`](./supabase/migrations/002_clinical_context.sql)
- [`supabase/migrations/003_revision_source_episode.sql`](./supabase/migrations/003_revision_source_episode.sql)

Create a **private** Storage bucket named `clinical-vault` and apply the owner-folder policies shown in the comments at the end of `001_initial_schema.sql`.

Obtain a Groq API key from the [Groq Console](https://console.groq.com/) and a Gemini API key from [Google AI Studio](https://aistudio.google.com/). Free tiers may change; verify current provider terms.

Copy the template and add your own local values:

```powershell
Copy-Item .env.example .env.local
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GROQ_API_KEY=
GEMINI_API_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Never commit `.env.local` or expose Groq/Gemini keys in the browser.

### 4. Switch to production auth

1. Set `DEMO_MODE = false` in `src/lib/demo-config.ts`.
2. Uncomment the marked `[PROD_AUTH]` blocks in `page.tsx`, `GoogleSignInButton.tsx`, the API routes, and the Supabase middleware files.
3. Verify Supabase Auth, RLS, storage policies, and redirect URLs with a test account.
4. Run all checks and redeploy.

## Vercel deployment

1. Import the repository at [vercel.com/new](https://vercel.com/new). Keep Framework Preset as **Next.js**, Root Directory as `./`, and Build Command as `npm run build`.
2. Add these environment variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL` — your Supabase project URL.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — your Supabase anon/public key.
   - `GROQ_API_KEY` — your server-side Groq key.
   - `GEMINI_API_KEY` — your server-side Gemini key.
   - `NEXT_PUBLIC_SITE_URL` — your exact live `https://...vercel.app` URL.
3. Deploy and wait for the build to finish.
4. After Vercel assigns the live URL, update `NEXT_PUBLIC_SITE_URL` to that exact URL and redeploy.
5. In Supabase **Authentication → URL Configuration → Redirect URLs**, add `https://<your-vercel-domain>/auth/callback`.
6. Run the judge flow above on a 390 px mobile viewport.
7. Push to GitHub only with explicit maintainer approval; Vercel then auto-deploys.

## Development checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```

All three must pass with zero errors. Do not push to GitHub or deploy until the maintainer explicitly approves the change.

## Repository structure

```text
src/
  app/          Next.js App Router pages, layouts, and API routes
  components/   Reusable UI, forms, sheets, event-hub, and handoff views
  hooks/        Consultation recording and browser capability hooks
  lib/          Supabase clients, AI config, schemas, crypto, demo seed, and data store
  types/        Shared clinical domain types
docs/           Product and technical specifications
supabase/
  migrations/   SQL schema and row-level security migrations
public/         Static public assets
```
