# Axon

*A patient-controlled clinical reasoning timeline that turns fragmented consultations, prescriptions, and lab reports into a 60-second doctor handoff.*

[![Free-tier prototype](https://img.shields.io/badge/%240-Free--Tier%20Prototype-6CA4DE)](#local-setup)
[![Open Source](https://img.shields.io/badge/Open%20Source-Prototype-E2F87B?labelColor=0F172A)](#)

**Your doctor's reasoning, remembered.**

Axon is a mobile-first prototype for capturing the context behind a care plan—not just the diagnosis or prescription. It helps patients organize visit notes, encrypted recordings, document extracts, medication changes, and follow-up dates into a shareable timeline.

> **Prototype notice:** Axon is not a medical device and does not provide diagnosis or treatment advice. It is not for emergencies. AI-generated summaries can be incomplete or incorrect; check them with a qualified clinician. A free-tier cost target depends on provider quotas and availability and is not guaranteed.

## The problem

Patients often become the memory bridge between disconnected doctors. Doctor 1 may transfer or be unavailable. Doctor 2 may only see a paper prescription, without knowing **why** Doctor 1 chose that medicine, which alternatives were considered, or what warning signs were discussed.

In busy Indian outpatient settings, a short visit—often designed around a 2–6 minute window—can include a fast verbal explanation in English, Hindi, or Hinglish. Important details are easy to forget within days. That documentation gap can mean repeated tests, conflicting prescriptions, and patients having to reconstruct their own medical history from memory.

Axon is designed around that patient-held context: what was said, what was written, what changed later, and why.

## The solution plan

Axon's product pillars are:

- **Consented live recording + 60-second debrief fallback:** Ask the clinician for permission before recording. If they decline, capture a brief post-visit debrief instead.
- **Real-time five-pillar reasoning nudges:** Gently prompt for diagnosis, alternatives considered, medication rationale, recovery timeline, and red flags.
- **Multimodal prescription, lab, and bill fusion:** Combine consultation transcript context with uploaded prescription, lab-report, doctor-note, and pharmacy-bill extracts.
- **Dual-mode output:** A concise **Doctor Brief (60s)** for the next clinician and **My Plain Summary** for the patient.
- **Direct phone handoff with grounded voice Q&A:** A target workflow for sharing a concise brief and asking questions grounded in the saved clinical sources.
- **Automatic “Revised with reason” timeline updates:** Keep medication and follow-up changes attributable to a visit, document, or patient update.

Some of these pillars are still roadmap goals. The current prototype includes recording/debrief capture, transcription and synthesis routes, encrypted original-file storage, document extraction, event timelines, adherence updates, and revision history. It does **not** yet provide a complete offline sync queue, service worker, phone-to-phone handoff, or grounded voice Q&A.

## Closed-loop clinical workflow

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
    H --> I["Grounded voice Q and A<br/>Planned"]
    H --> J["Live revision with reason"]
    I --> J
    J --> K["Updated medication and follow-up timeline"]
    K --> H
```

## Technical and privacy architecture

```mermaid
flowchart LR
    A["Next.js 15+ App Router PWA"] <-->|"Browser session and encrypted payloads"| B["Next.js API Routes"]
    A <-->|"AES-GCM keys stay in browser"| C["WebCrypto AES-GCM"]
    A <-->|"Offline cache target; not yet implemented"| D["IndexedDB"]
    B <-->|"Audio transcription"| E["Groq<br/>whisper-large-v3-turbo"]
    B <-->|"Reasoning and document extraction"| F["Google AI Studio<br/>gemini-3.5-flash / gemini-3.5-flash-lite"]
    A <-->|"Auth, owner-scoped reads"| G["Supabase Auth"]
    B <-->|"RLS-protected records and vector search"| H["Supabase Postgres + pgvector"]
    A <-->|"Encrypted originals"| I["Supabase Private Storage<br/>clinical-vault"]
```

### Privacy notes

- Original audio and uploaded document blobs are encrypted in the browser with WebCrypto AES-GCM before being stored in the private `clinical-vault` bucket.
- The browser encryption key is stored in the user's browser local storage. Axon includes a one-time migration to the `axon_vault_key_<userId>` key name so existing browser-held keys continue to decrypt previously saved files.
- Encrypted transcript payloads and structured clinical data are stored in Supabase tables protected by row-level security. Structured AI extracts and reasoning graphs are not end-to-end encrypted by the browser.
- Audio, transcripts, or document content may be sent to Groq or Google AI Studio for requested processing. Review those providers' terms and configure keys and accounts accordingly.
- IndexedDB offline caching and queued offline sync are architectural goals, not complete features in this prototype. Do not rely on the current app for offline access.

## Local setup

### 1. Clone and install

```bash
git clone <repository-url> axon
cd axon
npm install
```

Use the Node.js version supported by the installed Next.js release (Node.js 20.9 or newer is recommended).

### 2. Configure Supabase

Create a Supabase project and configure Google as an enabled OAuth provider:

1. In Supabase **Authentication → Providers**, enable Google and enter the OAuth client credentials from your Google Cloud project.
2. Set the Supabase Site URL to `http://localhost:3000`.
3. Add `http://localhost:3000/auth/callback` to the Supabase redirect URL allow list. Add your production callback when deploying.
4. In the Supabase SQL Editor, run the repository migrations in order:
   - [`001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
   - [`002_clinical_context.sql`](./supabase/migrations/002_clinical_context.sql)
   - [`003_revision_source_episode.sql`](./supabase/migrations/003_revision_source_episode.sql)
5. Create a **private** Storage bucket named `clinical-vault`. Apply the owner-folder Storage policies shown in the comments at the end of `001_initial_schema.sql`.

The first migration enables `pgvector` and configures row-level security for the clinical tables. Keep the bucket private; do not make medical files publicly readable.

### 3. Get API keys

Create provider accounts and obtain:

- A Groq API key from the [Groq Console](https://console.groq.com/).
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/).

Both providers offer free-tier options in supported accounts/regions, and the intended setup does not require a credit card. Quotas, eligibility, model access, and billing requirements may change; verify the current provider terms before use.

### 4. Configure environment variables

Copy the safe template, then add your own project values locally:

```powershell
Copy-Item .env.example .env.local
```

Set these variables in `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GROQ_API_KEY=
GEMINI_API_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Never put private keys in source files or commit `.env.local`. The `NEXT_PUBLIC_` Supabase values are browser-config values; keep Groq and Gemini keys server-side and private.

### 5. Run Axon

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and test in a mobile viewport around **375–430 px** wide. Use HTTPS in deployed environments for browser microphone and WebCrypto features.

## Repository structure

```text
src/
  app/          Next.js App Router pages, layouts, and API routes
  components/   Reusable UI, forms, document sheets, and event-hub views
  hooks/        Consultation recording and browser capability hooks
  lib/          Supabase clients, AI configuration, schemas, crypto, and sync logic
  types/        Shared clinical domain types
supabase/
  migrations/   SQL schema and row-level security migrations
public/         Static public assets
```

## Development checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```
