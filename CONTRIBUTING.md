# Contributing to Axon

Thanks for helping improve Axon. Axon is a clinical-context prototype, not a medical device. Treat all clinical data as sensitive.

## Local setup

1. Use Node.js 20.9 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in your own values. Never commit `.env.local`.
4. Run `npm run dev` and test at a mobile viewport around 390 px.
5. Keep `DEMO_MODE = true` unless you are explicitly testing production OAuth with a configured Supabase project.

## Before opening a pull request

Run all three checks:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

All three must pass with zero errors. Do not commit generated `.next` output, environment files, API keys, or patient data.

Write a short description of the behavior change, the screens affected, and how you verified the judge flow. Keep pull requests focused; split unrelated refactors into separate PRs.

## TypeScript standards

- Strict TypeScript is required. Do not use `any`; use `unknown` plus a narrow type guard when the shape is not known.
- Define shared clinical shapes in `src/lib/schemas.ts` or `src/types/` instead of duplicating inline object types.
- Prefer discriminated unions for AI intents, event statuses, and medication states.
- Keep API route request/response types explicit and validate untrusted input with Zod where available.
- Do not add `// @ts-ignore` or `// @ts-expect-error` without a linked explanation in the PR description.
- Avoid synchronous `setState` in effects; use promise callbacks or explicit event handlers.

## Tailwind standards

- Use Tailwind utilities directly; avoid inline `style` unless the value is dynamic.
- Keep the calm clinical palette: sky blue `#6CA4DE`, white `#FFFFFF`, lime `#E2F87B`, and 26 px rounded cards (`rounded-[26px]`).
- Prefer existing shared components in `src/components/ui/` before creating new primitives.
- Keep touch targets at least 44 px; the Doctor 2 mic button is 52 px.
- Use semantic text sizes (`text-[10px]`, `text-xs`, `text-sm`) and matched line heights so dense clinical content stays readable.
- Never add starter question chips or `speechSynthesis` read-aloud to the Doctor Handoff screen.

## Demo Mode

`DEMO_MODE` is controlled in `src/lib/demo-config.ts`. While it is `true`, the app uses the client-side Dexie cache and seeded demo records; production auth blocks remain commented with `[PROD_AUTH]` markers. Do not enable real clinical data flows unless Supabase Auth, RLS, private storage, and the production auth blocks have been verified.

`DEMO_USER_ID` is an opaque Dexie-only key. It is not a valid UUID and must never be sent to Supabase as a real user id.

## Safety and privacy

- Never log transcripts, API keys, or patient content.
- Keep Groq and Gemini keys server-side only.
- Maintain browser-side AES-GCM encryption for original audio and documents.
- Ground every clinical answer in recorded visits, prescriptions, lab reports, or revisions. If a detail is absent, return exactly: “Not recorded in previous visits or uploaded reports.”
- Preserve the anti-hallucination guardrail in `src/app/api/doctor-voice-assist/route.ts`; changes to that prompt require explicit review.
- Keep revisions attributable with `target_type`, `previous_value`, `new_value`, `revision_reason`, and `revised_by`.

## Commits and pushes

Write concise commit messages that describe the behavior change. Do not push to a shared remote until the maintainer explicitly approves the change.
