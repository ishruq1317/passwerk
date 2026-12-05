import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en/common.json'

// Each language is listed by its own name. No flags: flags are countries, not languages.
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
  { code: 'pl', name: 'Polski' },
] as const
export type Lang = (typeof LANGUAGES)[number]['code']
export const isLang = (v: string | undefined): v is Lang => LANGUAGES.some((l) => l.code === v)

// The language the visitor chose is necessary storage (it is listed in the Cookie Policy).
export const LANG_KEY = 'passwerk.lang'

/** URL first (handled by the router), then the saved choice, then the browser, then English. */
export function detectLanguage(): Lang {
  const saved = localStorage.getItem(LANG_KEY) ?? undefined
  if (isLang(saved)) return saved
  for (const l of navigator.languages ?? [navigator.language]) {
    const code = l.slice(0, 2).toLowerCase()
    if (isLang(code)) return code
  }
  return 'en'
}

export function rememberLanguage(lang: Lang) {
  localStorage.setItem(LANG_KEY, lang)
}

const loaders = import.meta.glob('../locales/*/*.json')

i18n
  .use({
    type: 'backend',
    read(lng: string, ns: string, cb: (e: unknown, d: unknown) => void) {
      if (lng === 'en' && ns === 'common') return cb(null, en)
      const load = loaders[`../locales/${lng}/${ns}.json`]
      if (!load) return cb(new Error(`missing ${lng}/${ns}`), null)
      load().then((m) => cb(null, (m as { default: unknown }).default), (e) => cb(e, null))
    },
  })
  .use(initReactI18next)
  .init({
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: LANGUAGES.map((l) => l.code),
    ns: ['common'],
    defaultNS: 'common',
    partialBundledLanguages: true,
    resources: { en: { common: en } },
    interpolation: { escapeValue: false },
    react: { useSuspense: true },
  })

export default i18n
