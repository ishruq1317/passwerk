import * as CC from 'vanilla-cookieconsent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import type { TFunction } from 'i18next'
import i18n, { LANGUAGES, type Lang } from './i18n'

// One source of truth for the banner and the Cookie Policy page. Only list what is really used.
export type Category = 'necessary' | 'preferences' | 'analytics'
export interface StorageItem {
  name: string
  kind: 'cookie' | 'localStorage'
  category: Category
  provider: string
  /** i18n key suffix under consent.items.<id> */
  id: string
}

const analyticsDomain = import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined
const supabaseRef = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.match(/\/\/([^.]+)\./)?.[1] ?? '<project>'

export const STORAGE_ITEMS: StorageItem[] = [
  { id: 'session', name: `sb-${supabaseRef}-auth-token`, kind: 'localStorage', category: 'necessary', provider: 'Passwerk (Supabase Auth)' },
  { id: 'consent', name: 'cc_cookie', kind: 'cookie', category: 'necessary', provider: 'Passwerk' },
  { id: 'language', name: 'passwerk.lang', kind: 'localStorage', category: 'necessary', provider: 'Passwerk' },
  { id: 'theme', name: 'passwerk.theme', kind: 'localStorage', category: 'preferences', provider: 'Passwerk' },
  { id: 'site', name: 'passwerk.site', kind: 'localStorage', category: 'preferences', provider: 'Passwerk' },
  ...(analyticsDomain
    ? [{ id: 'analytics', name: 'plausible.io (no cookies)', kind: 'cookie', category: 'analytics', provider: 'Plausible Insights OÜ (EU)' } as StorageItem]
    : []),
]

export const CATEGORIES: Category[] = analyticsDomain ? ['necessary', 'preferences', 'analytics'] : ['necessary', 'preferences']

// The policy version changes whenever the list changes, which asks everyone again.
export const REVISION = [...JSON.stringify(STORAGE_ITEMS.map((i) => [i.name, i.category]))]
  .reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 100_000, 7)

const PREF_KEYS = STORAGE_ITEMS.filter((i) => i.category === 'preferences').map((i) => i.name)

/** Preferences are written only after consent; reading is always allowed. */
export const prefs = {
  get: (key: string) => localStorage.getItem(key),
  set: (key: string, value: string) => {
    if (CC.acceptedCategory('preferences')) localStorage.setItem(key, value)
  },
}

const prefListeners = new Set<() => void>()
export const onConsentChange = (fn: () => void) => {
  prefListeners.add(fn)
  return () => { prefListeners.delete(fn) }
}

function applyConsent() {
  // cookieconsent clears cookies only; localStorage is ours to clear.
  if (!CC.acceptedCategory('preferences')) PREF_KEYS.forEach((k) => localStorage.removeItem(k))
  if (analyticsDomain && CC.acceptedCategory('analytics')) loadAnalytics()
  prefListeners.forEach((fn) => fn())
}

let analyticsLoaded = false
function loadAnalytics() {
  if (analyticsLoaded) return
  analyticsLoaded = true
  const s = document.createElement('script')
  s.src = 'https://plausible.io/js/script.manual.js'
  s.defer = true
  s.dataset.domain = analyticsDomain
  document.head.appendChild(s)
}

/** Called on every route change; sends nothing unless analytics was accepted. */
export function trackPageview() {
  const w = window as unknown as { plausible?: (e: string) => void }
  if (analyticsDomain && CC.acceptedCategory('analytics')) w.plausible?.('pageview')
}

function translation(t: TFunction, lang: Lang): CC.Translation {
  const row = (i: StorageItem) => ({
    name: i.name,
    purpose: t(`consent.items.${i.id}.purpose`),
    lifetime: t(`consent.items.${i.id}.lifetime`),
    provider: i.provider,
  })
  const table = (c: Category) => ({
    headers: { name: t('consent.table.name'), purpose: t('consent.table.purpose'), lifetime: t('consent.table.lifetime'), provider: t('consent.table.provider') },
    body: STORAGE_ITEMS.filter((i) => i.category === c).map(row),
  })
  const options = LANGUAGES.map((l) => `<option value="${l.code}"${l.code === lang ? ' selected' : ''}>${l.name}</option>`).join('')
  return {
    consentModal: {
      title: t('consent.title'),
      description:
        `<label class="cc-lang"><span>${t('common.language')}</span><select id="cc-lang" aria-label="${t('common.language')}">${options}</select></label>` +
        `<span class="cc-text">${t('consent.description')}</span>`,
      acceptAllBtn: t('consent.acceptAll'),
      acceptNecessaryBtn: t('consent.rejectAll'),
      showPreferencesBtn: t('consent.customise'),
      footer: `<a href="/${lang}/cookies">${t('legal.cookies')}</a><a href="/${lang}/privacy">${t('legal.privacy')}</a>`,
    },
    preferencesModal: {
      title: t('consent.prefsTitle'),
      acceptAllBtn: t('consent.acceptAll'),
      acceptNecessaryBtn: t('consent.rejectAll'),
      savePreferencesBtn: t('consent.save'),
      closeIconLabel: t('common.close'),
      sections: [
        { description: t('consent.prefsIntro') },
        ...CATEGORIES.map((c) => ({
          title: t(`consent.categories.${c}.title`),
          description: t(`consent.categories.${c}.description`),
          linkedCategory: c,
          cookieTable: table(c),
        })),
        { title: t('consent.moreTitle'), description: `<a href="/${lang}/cookies">${t('legal.cookies')}</a>` },
      ],
    },
  }
}

let started = false
// CC.run is async (it loads the banner translation); every call below waits for it.
let markReady: () => void = () => {}
const ready = new Promise<void>((r) => { markReady = r })
let pickLanguage: (lang: Lang) => void = () => {}
export const setLanguagePicker = (fn: (lang: Lang) => void) => { pickLanguage = fn }

export function startConsent(lang: Lang) {
  if (started) return
  started = true
  document.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement
    if (el.id === 'cc-lang') pickLanguage(el.value as Lang)
  })
  void CC.run({
    mode: 'opt-in',
    revision: REVISION,
    autoShow: false,
    disablePageInteraction: false,
    hideFromBots: false,
    cookie: { name: 'cc_cookie', expiresAfterDays: 182, sameSite: 'Lax' },
    guiOptions: {
      consentModal: { layout: 'box wide', position: 'bottom left', equalWeightButtons: true, flipButtons: false },
      preferencesModal: { layout: 'box', equalWeightButtons: true, flipButtons: false },
    },
    categories: Object.fromEntries(CATEGORIES.map((c) => [c, c === 'necessary' ? { readOnly: true, enabled: true } : {}])),
    language: {
      default: lang,
      translations: Object.fromEntries(
        LANGUAGES.map((l) => [l.code, async () => {
          await i18n.loadLanguages(l.code)
          return translation(i18n.getFixedT(l.code), l.code)
        }]),
      ),
    },
    onConsent: applyConsent,
    onChange: applyConsent,
  }).then(markReady)
}

export const consent = {
  /** Shows the banner unless a choice was already made. */
  showBanner: () => void ready.then(() => { if (!CC.validConsent()) CC.show(true) }),
  hideBanner: () => void ready.then(() => CC.hide()),
  showPreferences: () => void ready.then(() => CC.showPreferences()),
  hasChoice: () => CC.validConsent(),
  setLanguage: (lang: Lang) => ready.then(() => CC.setLanguage(lang, true)),
  accepted: (c: Category) => CC.acceptedCategory(c),
}
