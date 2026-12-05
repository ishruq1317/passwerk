# Third-party notices

Passwerk ships the following open-source packages in the site build. Each is used under its own licence; the full licence texts are in each package (`node_modules/<package>/LICENSE`) and at the linked repositories. Development tools (Vite, TypeScript, Playwright, Vitest, oxlint, the Supabase CLI, opentype.js) are not shipped.

| Package | Version | Licence | Source |
|---|---|---|---|
| @fontsource/space-grotesk | 5.3.0 | OFL-1.1 | https://github.com/fontsource/font-files |
| @fontsource/space-mono | 5.3.0 | OFL-1.1 | https://github.com/fontsource/font-files |
| @supabase/supabase-js | 2.120.0 | MIT | https://github.com/supabase/supabase-js |
| barcode-detector | 3.2.5 | MIT | https://github.com/Sec-ant/barcode-detector |
| class-variance-authority | 0.7.1 | Apache-2.0 | https://github.com/joe-bell/cva |
| cmdk | 1.1.1 | MIT | https://github.com/pacocoursey/cmdk |
| cn | 0.5.2 | MIT | https://github.com/shadcn-ui/cn |
| i18next | 27.2.11 | MIT | https://github.com/i18next/i18next |
| jspdf | 4.2.1 | MIT | https://github.com/parallax/jsPDF |
| lucide-react | 1.88.0 | ISC | https://github.com/lucide-icons/lucide |
| qrcode | 1.5.4 | MIT | https://github.com/soldair/node-qrcode |
| radix-ui | 1.8.2 | MIT | https://github.com/radix-ui/primitives |
| react | 19.3.1 | MIT | https://github.com/react/react |
| react-dom | 19.3.1 | MIT | https://github.com/react/react |
| react-easy-crop | 6.2.5 | MIT | https://github.com/ValentinH/react-easy-crop |
| react-i18next | 18.0.3 | MIT | https://github.com/i18next/react-i18next |
| react-router | 8.5.3 | MIT | https://github.com/remix-run/react-router |
| shadcn | 4.24.1 | MIT | https://github.com/shadcn-ui/ui |
| sonner | 2.0.8 | MIT | https://github.com/emilkowalski/sonner |
| tw-animate-css | 1.4.0 | MIT | https://github.com/Wombosvideo/tw-animate-css |
| vanilla-cookieconsent | 3.3.1 | MIT | https://github.com/orestbida/cookieconsent |
| zod | 4.6.7 | MIT | https://github.com/colinhacks/zod |
| zxing-wasm | 3.1.8 | MIT | https://github.com/Sec-ant/zxing-wasm |

## Fonts

- **Space Grotesk** by Florian Karsten, SIL Open Font License 1.1, via `@fontsource/space-grotesk`.
- **Space Mono** by Colophon Foundry, SIL Open Font License 1.1, via `@fontsource/space-mono`.

The logo wordmark in `public/brand/logo.svg` is Space Grotesk Bold converted to outlines (permitted by the OFL).

## Images

- **Demo portraits** (`public/demo/portraits/p1–p10.svg`): generated illustrations made for this project by `scripts/brand.mjs`. They do not depict real people. Same licence as the project (MIT).
- **Demo certificate** (`public/demo/certificate.svg`): generated for this project, marked "DEMO – NOT A REAL CERTIFICATE". MIT.
- **Icons**: Lucide (ISC).
- No stock photographs are used.

## Services

The deployed site uses Supabase (database, auth, storage, functions) and Vercel (hosting). Plausible analytics is only loaded when configured and accepted.
