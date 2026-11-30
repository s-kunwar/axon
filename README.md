# Axon — The Patient's Clinical Reasoning Timeline

Axon captures the verbal **why** behind prescriptions and diagnoses during outpatient visits, then turns clinical language into a clearer patient summary. It gives the next clinician a grounded 60-second handoff with voice or text Q&A and a timeline that records plan changes as **Revised with reason**.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Docker Ready](https://img.shields.io/badge/Docker-ready%20on%20port%203000-2496ED?logo=docker&logoColor=white)](#judge-quick-start--verification-guide)
[![Zero-Env Judge Demo](https://img.shields.io/badge/Judge%20Demo-zero--env-success)](#judge-quick-start--verification-guide)
[![Next.js 16 + TypeScript](https://img.shields.io/badge/Next.js-16.4.6%20%2B%20TypeScript-000000?logo=next.js)](#architecture)

> **Live demo:** Not provided yet — [add a live demo URL](#).
>
> **Demo video walkthrough:** Not provided yet — [add a video URL](#).

> **Prototype notice:** Axon is a prototype, not a medical device. It does not diagnose, recommend treatment, or replace a clinician. It is not for emergencies. AI summaries may be incomplete or incorrect; verify clinical details with a qualified professional. Do not enter real patient information in Judge Demo Mode.

## The problem

Patients often become the memory bridge between disconnected doctors. Doctor 1 may transfer or be unavailable; Doctor 2 may receive only a paper prescription and not know why Doctor 1 chose that medicine, which alternatives were considered, or what warning signs were explained.

In busy Indian outpatient settings, consultations may last only a few minutes. Verbal explanations in English, Hindi, or Hinglish can be forgotten within days, leaving patients to reconstruct their history and contributing to repeated tests or conflicting prescriptions.

### Why a document locker or generic chatbot is not the same

This is a product-scope comparison, not a claim about every implementation of the named services.

| Capability | PDF lockers / ABHA | Generic ChatGPT or Gemini chat | Axon |
|---|---|---|---|
| In-consult passive capture | Usually stores documents a patient provides; not designed around a consented visit capture flow | Depends on what a user types or uploads | Consented recording flow plus a post-visit note/debrief option |
| Five-pillar reasoning extraction | No visit reasoning extraction in this app category by default | Possible when prompted, but not a structured Axon timeline workflow | Structured diagnosis, differentials, medication rationale, recovery timeline, and red flags |
| 60-second doctor handoff view | Document access rather than this app's synthesized handoff screen | A chat response rather than a persistent event handoff | Event-specific clinical handoff view with source references |
| State revisions | No Axon-style medication/diagnosis revision history | Chat history does not update Axon's clinical state | Plan changes can be saved with a reason and shown in the timeline |
| Grounded refusal for unrecorded details | Not applicable | Depends on model, prompt, and context | Q&A is prompted to use supplied visit context and return a fixed “Not recorded” response when evidence is absent |
| Offline access | Depends on the specific locker and client | Usually requires network access | Demo records are stored in browser IndexedDB; offline app-shell loading is not guaranteed |

## Architecture

### Closed-loop clinical workflow

```mermaid
flowchart TD
    A["Patient starts a visit"] --> B{"Explicit consent"}
    B -->|"Agreed"| C["Live speech capture"]
    B -->|"Declined"| D["Post-visit debrief or text note"]
    C --> E["Five-pillar reasoning nudges"]
    D --> F["Consultation notes"]
    E --> G["Prescription lab and bill uploads"]
    F --> G
    G --> H["Clinical reasoning graph and plain-language decoder"]
    H --> I["Dexie IndexedDB local records"]
    H --> J["Optional Supabase records"]
    J --> K["WebCrypto AES-GCM for audio and document files"]
    K --> L["Private Supabase Storage"]
    I --> M["Doctor 2 handoff view"]
    J --> M
    M --> N["Context-grounded voice or text Q and A"]
    N --> O["Plan revision with reason"]
    O --> P["Updated medication and event timeline"]
    P --> M
```

### Docker and hybrid inference

```mermaid
flowchart LR
    A["Judge or user browser"] --> B["Docker container running Next.js 16 standalone on port 3000"]
    B --> C["Application pages and API routes"]
    C --> D["Judge Demo Mode and Dexie IndexedDB in browser"]
    C --> E["Optional Supabase Postgres and pgvector"]
    C --> F{"AI keys configured"}
    F -->|"No"| G["Structured Key not set response"]
    F -->|"Yes"| H["Groq Whisper large v3 turbo"]
    F -->|"Yes"| I["Google Gemini 3.5 Flash or Flash Lite"]
```

**Version note:** The checked-in `package.json` uses Next.js **16.4.6**, not Next.js 15. The badge and diagrams reflect the actual dependency. Docker uses the standalone output from this installed Next.js version.

**Storage and Q&A details:** When Supabase credentials are absent, Axon uses browser IndexedDB through Dexie for clinical records. In configured Supabase mode, audio and uploaded document files are encrypted in the browser with WebCrypto AES-GCM before private Storage upload; structured clinical records and AI extracts are not end-to-end encrypted. The handoff sends assembled event and visit context to the grounded Q&A route. Although the schema stores episode chunks and embeddings, the normal handoff request does not perform vector similarity search; this README therefore does not describe that path as RAG.

## Judge Quick-Start & Verification Guide

### Zero-configuration Docker startup

No `.env` file and no secret API keys are required to build, start, or explore the default Judge Demo Mode. The app builds with missing keys, and AI routes return structured “Key not set” responses instead of attempting provider calls.

```bash
git clone https://github.com/s-kunwar/axon.git
cd axon
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The interface is mobile-first; use a 390 px mobile viewport or a desktop browser to view its centered mobile-width layout. Stop the container with `Ctrl+C`; run `docker compose down` to remove the stopped container.

### What works without API keys

`DEMO_MODE = true` is enabled in `src/lib/demo-config.ts`. The app seeds three fictional, realistic **health-event cases** into browser storage using Dexie.js and IndexedDB. Each case currently has one seeded consultation episode; they are not multi-visit cases.

1. **Right Eye Infection — Meds Going On:** Ophthalmology case with timestamped sample Hinglish/English transcript segments, a working diagnosis, ruled-out differentials, medication rationale, jargon decoder, and a clickable seeded prescription for Vigamox (moxifloxacin 0.5%).
2. **Subclinical Hypothyroidism — Review due in 14 days:** Endocrinology case with a clickable seeded lab report showing high TSH and normal Free T4, a medication plan, and a dynamically refreshed follow-up date.
3. **Left Ankle Ligament Sprain — Resolved:** Orthopedic case with a historical **Revised with reason** medication revision: oral Aceclofenac is replaced by topical Diclofenac gel and ice due to reported gastritis history.

The sample profile includes a Penicillin allergy. The seed data is illustrative and fictional; it is not medical advice or a real patient record.

### Four-step judge walkthrough

1. Open `/` and select **Launch Live Demo** to enter `/dashboard`.
2. Open one of the three events. Switch between **Doctor Brief** and **Plain Summary**, and open the attached prescription, lab report, or consultation to inspect its seeded details. The current button labels are **Doctor Brief** and **Plain Summary**.
3. Select **Doctor Handoff & Q&A** at `/event/[eventId]/handoff` to inspect the clinical handoff, patient safety strip/allergies, and **Exit Doctor Mode** confirmation.
4. To inspect browser-local persistence, load the app and event first, then disable network access in DevTools and refresh. IndexedDB data remains on that browser, but this repository does **not** register a service worker, so a fully offline page reload is not guaranteed if the browser lacks cached app assets.

### Graceful “Key not set” behavior

When provider keys are omitted, these AI-backed routes check configuration before initializing an SDK:

| Route | Feature | Missing-key behavior |
|---|---|---|
| `/api/transcribe` | Live audio transcription | HTTP 200 with `keyNotSet: true` and an empty segment list |
| `/api/nudge` | Five-pillar nudges | HTTP 200 with `keyNotSet: true` and no nudge |
| `/api/parse-document` | New prescription/report analysis | HTTP 400 with `keyNotSet: true` |
| `/api/synthesize-episode` | AI episode synthesis | HTTP 400 with `keyNotSet: true` |
| `/api/doctor-voice-assist` | Handoff Q&A and AI revisions | HTTP 200 with `keyNotSet: true` |

The UI shows an amber notice when these responses are received. The flows remain navigable; seeded records, local event creation and status updates, and IndexedDB persistence do not require AI keys. For a consultation without a microphone or transcription key, open the recording setup's **Quick Dictation / Wispr Flow Text Note** panel and save a text note. Live transcription and generated analysis still require the relevant provider key.

## Optional live AI and Supabase setup

### Add provider credentials

Copy the placeholder template to `.env.local` for local development:

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Replace the placeholders with credentials from your Supabase project, Groq Console, and Google AI Studio:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-public-key
GROQ_API_KEY=your-groq-api-key
GEMINI_API_KEY=your-gemini-api-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Keep `.env.local` private and never commit real keys. Build-time `NEXT_PUBLIC_*` values are public client configuration, not secrets. Supabase is optional for the seeded demo; without its URL and anon key, Axon routes the data store to Dexie/IndexedDB. With Supabase configured, create the private `clinical-vault` Storage bucket and apply the owner-folder policies documented in the SQL comments.

To run locally:

```bash
npm install
npm run dev
```

For Docker, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL` as build arguments/environment values; set `GROQ_API_KEY` and `GEMINI_API_KEY` at runtime. The Compose file intentionally does not require `env_file`.

### Supabase schema setup

Apply the migrations in order:

1. [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
2. [`supabase/migrations/002_clinical_context.sql`](./supabase/migrations/002_clinical_context.sql)
3. [`supabase/migrations/003_revision_source_episode.sql`](./supabase/migrations/003_revision_source_episode.sql)

The schema includes health events, clinical episodes, event documents, timeline revisions, episode chunks with 768-dimensional embeddings, and patient profiles. Row-level security policies are defined for the user-owned clinical tables.

### Re-enable Google OAuth

The checked-in app intentionally runs as a demo. Restoring production authentication requires more than adding keys:

1. Set `DEMO_MODE = false` in `src/lib/demo-config.ts`.
2. Review and restore the commented `[PROD_AUTH]` blocks in the landing page, sign-in component, API routes, and Supabase session/proxy code.
3. Configure Google OAuth in Supabase, including the local and production callback URLs, and create the private Storage bucket and policies.
4. Review the current event and profile server actions and API authorization paths, then test access controls with an authenticated test account before handling real data.

Do not treat this repository's demo-mode auth setup as production-ready. Validate Supabase RLS, Storage policies, API authorization, and privacy requirements before deployment with real patient information.

## Repository structure

```text
axon/
├── src/
│   ├── app/                 # App Router pages, layouts, and API routes
│   ├── components/          # Dashboard, event, document, profile, and handoff UI
│   ├── hooks/               # Consultation recorder and wake-lock hooks
│   ├── lib/                 # AI, Supabase, schemas, crypto, Dexie, and data store
│   └── types/               # Shared clinical TypeScript types
├── supabase/
│   └── migrations/          # Initial schema and clinical-context migrations
├── docs/                    # Product and technical specifications
├── public/                  # Static assets
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── CONTRIBUTING.md
└── LICENSE
```

## Open source

Axon is an original codebase built from scratch during the hackathon and released under the [MIT License](./LICENSE). Contributions are welcome; see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Documentation and checks

- [Product and UI/UX specification](./docs/01_PRODUCT_AND_UI_UX_SPEC.txt)
- [Technical architecture and codebase plan](./docs/02_TECHNICAL_ARCHITECTURE_AND_CODEBASE_PLAN.txt)

Run the project's checks before submitting changes:

```bash
npx tsc --noEmit
npm run lint
npm run build
```
