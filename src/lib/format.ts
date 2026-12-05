import i18n from './i18n'

// Dates and numbers always go through Intl for the active locale.
export const formatDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
  iso ? new Intl.DateTimeFormat(i18n.language, { timeZone: iso.length === 10 ? 'UTC' : undefined, ...opts }).format(new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso)) : '—'

export const formatDateTime = (iso: string | null | undefined) =>
  formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' })

export const formatTime = (iso: string) => formatDate(iso, { timeStyle: 'short' })

export const formatNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(i18n.language, opts).format(n)

export const todayIso = () => new Date().toISOString().slice(0, 10)

export const addMonths = (iso: string, months: number) => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}
