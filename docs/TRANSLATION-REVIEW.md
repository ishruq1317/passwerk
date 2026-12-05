# Translation review

English (`src/locales/en`) is the source. German, French, Spanish, Italian and Polish were translated with AI assistance and **have not been reviewed by native speakers**. Please review them before relying on them, especially the legal pages.

`npm test` checks that every language has the same keys and the same `{{placeholders}}` as English, and that every key used in the code exists. It cannot check meaning, tone or legal accuracy.

## What to review, per language

Each file pair: `src/locales/<lang>/common.json` (the app, about 560 strings) and `src/locales/<lang>/legal.json` (privacy notice, terms, imprint).

| Language | Status | Term choices made by the translator, to confirm |
|---|---|---|
| Deutsch (de) | Not reviewed | "Bauleitung" for the manager role; "Pausiert" for suspended; "Gesperrt" for blocked; "Prüfungen" for Reviews; "Übersicht" for Dashboard; "Mitarbeitende" in plurals, generic masculine "Mitarbeiter" in some singular labels; legal text uses "Verantwortlicher" and "Auftragsverarbeiter" (GDPR terms). |
| Français (fr) | Not reviewed | "CGU" for Terms; "Travailleur" for worker; "Vérifications" for Reviews; plain spaces before `:` `?` `!` instead of narrow no-break spaces. |
| Español (es) | Not reviewed | "Responsable de obra" for manager; "Subcontratista"; "Empresa" for employer; "Panel" for Dashboard; "NIF-IVA" for VAT ID. |
| Italiano (it) | Not reviewed | Gender-neutral reason forms ("Manca: …"); "I miei accessi" for My history; "Verifiche" for Reviews; "Responsabile di cantiere" for manager; "Statistiche"; "Colore principale" for accent colour. |
| Polski (pl) | Not reviewed | Plural forms use `_one/_few/_many/_other`; the notifications count uses the same wording in all forms; "Budowa" for site; "Kierownik budowy" for manager; "identyfikator" for ID card; "Dopuszczony" for cleared. The legal text is the least checked of all. |

## Things that are the same in every language

- The legal pages are templates with `[PLACEHOLDERS]` (company name, address, register number, supervisory authority). A lawyer must fill and check them in each language you publish.
- Status words on the green/red scan screen ("Cleared", "Not cleared") are deliberately short. Keep them to one or two words: they are shown in very large type.
- Dates and numbers are formatted by the browser (`Intl`), not by the translation files.

## How to submit a fix

Edit the JSON file, run `npm test`, and open a pull request. Please say in the pull request which language you are a native speaker of.
