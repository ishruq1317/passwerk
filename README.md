<div align="center">

<img src="public/brand/logo.svg" alt="Passwerk" height="52">

**Workforce ID cards with live compliance: know who is cleared before they step on site.**

[![Live demo](https://img.shields.io/badge/live%20demo-passwerk--alpha.vercel.app-2F5BFF)](https://passwerk-alpha.vercel.app)
[![CI](https://github.com/ishruq1317/passwerk/actions/workflows/ci.yml/badge.svg)](https://github.com/ishruq1317/passwerk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0E1116)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-149ECA)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/card-front-dark.png">
  <img src="docs/card-front-light.png" alt="Front of a sample Passwerk ID card for the fictional worker Alex Example" width="380">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/card-back-dark.png">
  <img src="docs/card-back-light.png" alt="Back of the sample card with the QR code that opens its live status" width="380">
</picture>

</div>

Passwerk keeps every worker's certificates in one place, prints an ISO ID-1 photo card with a QR code, and tells the gate checker in about two seconds whether that person is cleared for **this site, today**. A printed card never goes stale: the QR code opens a live check, so an expired certificate or a suspended card turns the result red at once.

## Try it

**Live site: <https://passwerk-alpha.vercel.app>**

On the sign-in page, under **Try the demo**, pick a role. Each click creates a private, fictional company ("Nordwerk Construction (demo)") that is deleted after 24 hours. No sign-up.

| Role | What to try |
|---|---|
| **Admin** | Dashboard, workers with every status, the requirements grid, the review queue, card printing, suspend and reissue a card |
| **Gate checker** | The scanner. No card to hand? Use **Enter ID number** with one of the demo ID numbers shown under the field |
| **Worker** | Your own card, "Show to checker", certificates and who scanned you |

**Scan a real card:** point your phone camera at the QR code on the card above. It opens the live check of the showcase card ([`/v/s7ozav1SNFDk-voyLwixAA`](https://passwerk-alpha.vercel.app/v/s7ozav1SNFDk-voyLwixAA)), a fictional worker whose card stays valid.

## Features

**Set up once**
- Company profile, logo and accent colour; the card checks the colour's contrast and falls back to ink when it is too light.
- Sites, credential types (category, validity, whether a file is required) and a **requirements grid**: which credentials each trade needs on each site.

**Onboard workers**
- Personal invite links, or a company **join code** that prints as a QR poster for the site office.
- Workers add their own portrait (cropped in the browser to the card's photo ratio, with a face guide) and certificates (EXIF stripped before upload).
- A **review queue** for certificates and photos. Rejections need a reason the worker can act on.

**The card**
- ISO ID-1 (85.6 × 53.98 mm), front and back, as PNG or PDF with 3 mm bleed and crop marks, or A4 sheets of eight with mirrored backs.
- A colour band for worker type (employee, contractor, visitor). Never compliance: a printed card cannot update.
- ID numbers like `PW-7K4M-2Q9Z` with a Crockford mod-37 check symbol, so typos are caught at the gate.
- Lost card? Suspend, revoke, or reissue with the same ID number and a new QR code; the old one stops working immediately.

**At the gate**
- A full-screen green or red answer with an icon and a word (never colour alone), the reasons, and one tap to log entry or exit.
- Runs in the phone browser: native `BarcodeDetector` where available, a self-hosted zxing WebAssembly fallback elsewhere, torch toggle, manual ID entry.
- The public check page (`/v/<token>`) works with any phone camera and shows only what a gate needs.

**Afterwards**
- Dashboard: on site now, expiring in 30 days, waiting for review, refusals.
- Access log with filters and CSV export. Workers see every check of their card and who made it.
- In-app reminders 30 days, 7 days and on the day a certificate expires.
- Data rights: download all your data as JSON, delete your account.
- Six languages (English, Deutsch, Français, Español, Italiano, Polski), light and dark theme, keyboard and screen-reader friendly.

<!-- Screenshots are produced by `npm run screenshots` (Playwright against the real app with demo data). -->
| | |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Worker record](docs/screenshots/worker.png) |
| ![Scanner showing a green result](docs/screenshots/scanner.png) | ![Review queue](docs/screenshots/reviews.png) |
| ![Card printing](docs/screenshots/cards.png) | ![Access log](docs/screenshots/access-log.png) |

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| UI | React 19, TypeScript (strict), Vite | Fast builds, one language end to end |
| Routing | React Router | Locale-prefixed URLs (`/de/…`) and lazy-loaded pages |
| Styling | Tailwind CSS 4, shadcn/ui, Lucide | Accessible primitives, design tokens in CSS |
| Type | Space Grotesk and Space Mono via Fontsource | Self-hosted, no request to Google Fonts |
| i18n | i18next | Lazy-loaded locale files, plural rules per language |
| Forms | Zod | Same validation messages everywhere |
| Backend | Supabase: Postgres 17, Auth, Storage, Edge Functions, pg_cron | Row Level Security as the security boundary; no custom server |
| Card | qrcode, jsPDF, react-easy-crop | Exact millimetre page sizes, QR as vector path |
| Scanner | BarcodeDetector + zxing-wasm ponyfill | Works on iOS and desktop browsers without native support |
| Consent | vanilla-cookieconsent | Opt-in, equal-weight buttons, language menu in the banner |
| Tests | Vitest, Playwright, axe-core, pgTAP | Logic, flows, accessibility and RLS |
| Hosting | Vercel (static site), GitHub Actions | Security headers, deploy only after every check passes |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React app<br/>(admin, manager, checker, worker)"]
    Public["Public check page<br/>/v/:token"]
  end
  subgraph Supabase
    Auth[Auth]
    DB[(Postgres + RLS)]
    Storage[(Private buckets<br/>photos, certificates)]
    Verify["Edge Function<br/>verify"]
    Cron[pg_cron<br/>reminders, retention, demo purge]
  end
  SPA -- "anon key + user JWT" --> Auth
  SPA -- "PostgREST, RLS" --> DB
  SPA -- "signed URLs (60–300 s)" --> Storage
  SPA -- "scan: token or ID number" --> Verify
  Public -- "token" --> Verify
  Verify -- "service role (server only)" --> DB
  Cron --> DB
```

The browser only ever holds the public anon key. The `verify` function is the one place that uses the service-role key: it resolves a token, computes compliance with the same code the app uses (`supabase/functions/_shared/compliance.ts`), returns the public fields to anyone and the full detail only to staff of the issuing company, and writes the access-log entry.

```mermaid
erDiagram
  organisations ||--o{ memberships : has
  organisations ||--o{ sites : runs
  organisations ||--o{ trades : defines
  organisations ||--o{ credential_types : defines
  sites ||--o{ requirements : needs
  trades ||--o{ requirements : needs
  credential_types ||--o{ requirements : "is required"
  organisations ||--o{ worker_profiles : employs
  worker_profiles ||--o{ credentials : holds
  credential_types ||--o{ credentials : "is type of"
  worker_profiles ||--o| cards : carries
  cards ||--|| card_tokens : "QR token"
  cards ||--o{ access_events : "checked at gate"
  sites ||--o{ access_events : at
  organisations ||--o{ invites : sends
  organisations ||--o{ audit_log : records
```

## Privacy and accessibility

- **What a scan shows to anyone:** cleared or not cleared, name, photo, trade, employer, the card's expiry date and the issuing company. Nothing else.
- **What it hides:** certificates, the reasons for a red result, ID numbers and everything else are visible only to staff of the issuing company. The QR code holds a random 128-bit token, no personal data. The check page sends `noindex` and is never cached.
- **Who sees the access log:** the company's admins and managers, the checker for their own entries, and each worker for checks of their own card. Entries are deleted automatically after the company's retention period (12 months by default, 1–120).
- **Gate checkers** never see certificates or worker profiles; they get only what the verify function returns.
- **Files** live in private buckets behind short-lived signed URLs. Photos are cropped and resized in the browser; EXIF data is removed. No biometric processing anywhere.
- **Cookies:** only what is needed by default. The Cookie Policy is generated from the same list that drives the banner. "Cookie settings" in the footer reopens the choices on every page.
- **Accessibility:** target WCAG 2.2 AA. axe runs in CI on public and signed-in pages, in light and dark themes. Status always has an icon and a word.
- **Content Security Policy:** a `<meta>` CSP generated at build time allows only this site and the configured Supabase project. A meta tag cannot set `frame-ancestors`, so `vercel.json` also sends `frame-ancestors 'none'` and `X-Frame-Options: DENY` as headers.
- **Legal pages** (Privacy Policy, Terms, Imprint) are **templates** with `[PLACEHOLDERS]`, marked as such on every page. They are not legal advice and need review before real use.

## Run it locally

**Prerequisites:** Node 24+, Docker (for the local Supabase stack), the Supabase CLI (installed as a dev dependency).

```bash
npm install
npx supabase start          # local Postgres, Auth, Storage, Edge Functions on :55321
npx supabase status -o env  # copy API_URL and ANON_KEY into .env.local (see below)
npm run dev                 # http://localhost:5173
```

| Variable | Where it is used | Required |
|---|---|---|
| `VITE_SUPABASE_URL` | Site build: the Supabase project URL | yes |
| `VITE_SUPABASE_ANON_KEY` | Site build: the public anon key (safe in the browser; RLS protects data) | yes |
| `VITE_SITE_URL` | Site build: absolute URL for the share image | no |
| `VITE_SMTP_ENABLED` | `true` shows magic-link sign-in and password-reset emails | no (default off) |
| `VITE_GOOGLE_AUTH` | `true` shows "Continue with Google" | no |
| `VITE_PLAUSIBLE_DOMAIN` | Enables cookie-free analytics, only after consent | no |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` | CLI only: link the project, push migrations, deploy the function | for deploys |
| `VERCEL_TOKEN` | CI only (GitHub secret) | for CI deploys |

The service-role key is never a `VITE_` variable and never part of the site build; `npm run check:secrets` fails the build if a non-anon Supabase key shows up in `dist/`.

**Deploy the backend to your own project:**

```bash
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase functions deploy verify --no-verify-jwt
```

## Tests

| Command | What it covers |
|---|---|
| `npm test` | Vitest: compliance rules (every status and reason), ID number check symbol, contrast maths, card PDF sizes, every locale has every key and the same placeholders |
| `npx supabase test db` | pgTAP: one company cannot read or change another's data, a gate checker cannot read certificates, a worker cannot approve their own upload or make themself admin |
| `npm run test:e2e` | Playwright + axe: sign-up, sign-in, sign-out, demo entry, joining with a join code, approving a certificate, issuing a card, the printed QR decodes to the right link, a scan (fed a QR through a fake camera) logs an entry, suspending a card turns the public check red, the public JSON has only public fields, the consent checks, switching language, and no axe violations |
| `npm run screenshots` | Regenerates the README and landing-page screenshots from the real app |

CI runs all of it on every push against a local Supabase stack, and deploys to Vercel from `main` only when everything passes.

## Roadmap and known limits

**Later**
- Email and push reminders (in-app only today; email needs SMTP, see below).
- Offline mode for the scanner at sites without signal.
- Bulk import of workers from CSV; NFC cards.
- Reports for audits across sites and date ranges.

**Known limits, stated plainly**
- Without SMTP credentials, email confirmation is off, password-reset and magic-link emails are not available, and invites work through copyable links and join codes. Supabase's built-in mailer is for testing only.
- The pricing on the landing page is **example pricing**, not an offer. This is a portfolio project.
- Translations were produced with AI assistance and still need review by native speakers; see [docs/TRANSLATION-REVIEW.md](docs/TRANSLATION-REVIEW.md).
- Legal texts are templates awaiting legal review.
- The demo portraits are generated illustrations, not photos.

## License and credits

MIT, see [LICENSE](LICENSE). Third-party components and their licences are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Fonts: Space Grotesk and Space Mono (SIL Open Font License 1.1). Demo people, companies and certificates are fictional.
