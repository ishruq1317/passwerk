import { Check, Copy, Link2, Plus, Printer, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { qrPath } from '@/components/card/IdCard'
import { Confirm } from '@/components/Confirm'
import { PageHeader } from '@/components/EmptyState'
import { LogoMark } from '@/components/Logo'
import { RowsSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth, type Organisation, type Role } from '@/lib/auth'
import { contrast, safeAccent } from '@/lib/contrast'
import { loadOrgData, logoUrl, type OrgData } from '@/lib/data'
import { TextField, useZodForm } from '@/lib/form'
import { formatDate } from '@/lib/format'
import { LANGUAGES } from '@/lib/i18n'
import { randomName } from '@/lib/images'
import { errorKey, supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

const TABS = ['company', 'sites', 'types', 'requirements', 'people', 'join'] as const
const LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

function useCopy() {
  const { t } = useTranslation()
  return (text: string) => navigator.clipboard.writeText(text).then(() => toast.success(t('common.copied')), () => toast.error(t('common.copyFailed')))
}

/** Everything an admin sets up once: company, sites, credential types, requirements, people and the join code. */
export default function Setup() {
  const { t } = useTranslation()
  const { org } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((x) => x === params.get('tab')) ?? 'company'
  const q = useAsync(loadOrgData, [])
  const d = q.data

  const steps = d && [
    { tab: 'sites', done: d.sites.length > 0 },
    { tab: 'types', done: d.types.length > 0 },
    { tab: 'requirements', done: d.requirements.length > 0 },
    { tab: 'people', done: d.workers.length > 0 },
  ] as const

  return (
    <div>
      <PageHeader title={t('setup.title')} description={t('setup.subtitle')} />
      {steps && steps.some((s) => !s.done) && (
        <ol className="mb-6 grid gap-2 rounded-md border bg-card p-4 sm:grid-cols-4" aria-label={t('setup.checklist')}>
          {steps.map((s, i) => (
            <li key={s.tab}>
              <button type="button" onClick={() => setParams({ tab: s.tab })} className="flex min-h-11 w-full items-center gap-2 rounded px-2 text-left text-sm hover:bg-muted">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full border text-xs ${s.done ? 'border-go bg-go text-white' : ''}`}>
                  {s.done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                </span>
                <span>{t(`setup.step.${s.tab}`)}</span>
                <span className="sr-only">{s.done ? t('setup.stepDone') : t('setup.stepTodo')}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList className="mb-4 h-auto flex-wrap">
          {TABS.map((x) => <TabsTrigger key={x} value={x} className="min-h-11 px-3">{t(`setup.tabs.${x}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="company">{org && <Company org={org} />}</TabsContent>
        {!d ? <RowsSkeleton /> : (
          <>
            <TabsContent value="sites">
              <EntityList table="sites" rows={d.sites} onChange={q.reload} cols={[
                { key: 'name', label: t('setup.sites.name'), required: true, max: 120 },
                { key: 'address', label: t('setup.sites.address'), max: 200 },
              ]} empty={t('setup.sites.empty')} />
            </TabsContent>
            <TabsContent value="types">
              <EntityList table="credential_types" rows={d.types} onChange={q.reload} cols={[
                { key: 'name', label: t('setup.types.name'), required: true, max: 120 },
                { key: 'category', label: t('setup.types.category'), max: 60 },
                { key: 'validity_months', label: t('setup.types.validity'), kind: 'number' },
                { key: 'evidence_required', label: t('setup.types.evidence'), kind: 'bool' },
              ]} empty={t('setup.types.empty')} />
            </TabsContent>
            <TabsContent value="requirements">
              <div className="mb-6">
                <h2 className="mb-2 font-semibold">{t('setup.trades.title')}</h2>
                <EntityList table="trades" rows={d.trades} onChange={q.reload} cols={[{ key: 'name', label: t('setup.trades.name'), required: true, max: 80 }]} empty={t('setup.trades.empty')} />
              </div>
              <Requirements d={d} onChange={q.reload} />
            </TabsContent>
          </>
        )}
        <TabsContent value="people"><People /></TabsContent>
        <TabsContent value="join">{org && <JoinCode org={org} />}</TabsContent>
      </Tabs>
    </div>
  )
}

const companySchema = z.object({
  name: z.string().trim().min(2, 'errors.nameShort').max(120, 'errors.tooLong'),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'setup.company.accentInvalid'),
  lost_card_contact: z.string().trim().max(120, 'errors.tooLong'),
  retention_months: z.string().regex(/^\d{1,3}$/, 'setup.company.retentionInvalid').refine((v) => +v >= 1 && +v <= 120, 'setup.company.retentionInvalid'),
})

function Company({ org }: { org: Organisation }) {
  const { t } = useTranslation()
  const { refresh } = useAuth()
  const [uploading, setUploading] = useState(false)
  const form = useZodForm(companySchema, {
    name: org.name, accent: org.accent, lost_card_contact: org.lost_card_contact ?? '', retention_months: String(org.retention_months),
  })
  const accent = String(form.values.accent)
  const accentOk = /^#[0-9a-f]{6}$/i.test(accent) && contrast(accent, '#FFFFFF') >= 4.5
  const logo = logoUrl(org.logo_path)

  const save = form.submit(async (v) => {
    const { error } = await supabase.from('organisations').update({
      name: v.name, accent: v.accent.toUpperCase(), lost_card_contact: v.lost_card_contact || null, retention_months: Number(v.retention_months),
    }).eq('id', org.id)
    if (error) { toast.error(t(errorKey(error))); return }
    toast.success(t('common.saved'))
    await refresh()
  })

  const upload = async (file: File | undefined) => {
    if (!file) return
    const ext = LOGO_TYPES[file.type]
    if (!ext) { toast.error(t('setup.company.logoType')); return }
    if (file.size > 1024 * 1024) { toast.error(t('setup.company.logoSize')); return }
    setUploading(true)
    try {
      const path = `${org.id}/${randomName(ext)}`
      const up = await supabase.storage.from('logos').upload(path, file, { contentType: file.type })
      if (up.error) throw up.error
      const { error } = await supabase.from('organisations').update({ logo_path: path }).eq('id', org.id)
      if (error) throw error
      if (org.logo_path) await supabase.storage.from('logos').remove([org.logo_path])
      await refresh()
      toast.success(t('setup.company.logoSaved'))
    } catch (e) {
      toast.error(t(errorKey(e as Error)))
    } finally { setUploading(false) }
  }

  const removeLogo = async () => {
    const { error } = await supabase.from('organisations').update({ logo_path: null }).eq('id', org.id)
    if (error) { toast.error(t(errorKey(error))); return }
    if (org.logo_path) await supabase.storage.from('logos').remove([org.logo_path])
    await refresh()
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
      <form onSubmit={save} noValidate className="grid max-w-xl gap-4">
        <TextField form={form} name="name" label={t('setup.company.name')} autoComplete="organization" />
        <div className="grid gap-1.5">
          <Label htmlFor="accent">{t('setup.company.accent')}</Label>
          <div className="flex gap-2">
            <input type="color" aria-label={t('setup.company.accentPicker')} value={accentOk || /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#2F5BFF'}
              onChange={(e) => form.set('accent', e.target.value.toUpperCase())} className="h-11 w-14 cursor-pointer rounded-md border bg-transparent p-1" />
            <Input {...form.bind('accent')} className="h-11 font-mono uppercase" maxLength={7} />
          </div>
          {form.errors.accent ? <p id="accent-error" role="alert" className="text-sm text-destructive">{t(form.errors.accent)}</p>
            : !accentOk && <p className="text-sm text-expiring-fg">{t('setup.company.accentLow')}</p>}
        </div>
        <TextField form={form} name="lost_card_contact" label={t('setup.company.lostCard')} hint={t('setup.company.lostCardHint')} />
        <TextField form={form} name="retention_months" label={t('setup.company.retention')} hint={t('setup.company.retentionHint')} inputMode="numeric" />
        <div><Button type="submit" className="h-11" disabled={form.busy}>{t('common.save')}</Button></div>
      </form>
      <div className="grid content-start gap-3">
        <p className="text-sm font-medium">{t('setup.company.logo')}</p>
        <div className="grid h-28 place-items-center rounded-md border bg-white p-3">
          {logo ? <img src={logo} alt={t('setup.company.logoAlt', { name: org.name })} className="max-h-full max-w-full object-contain" />
            : <span className="text-sm font-bold" style={{ color: safeAccent(org.accent) }}>{org.name}</span>}
        </div>
        <p className="text-xs text-muted-foreground">{t('setup.company.logoHint')}</p>
        <div className="flex gap-2">
          <Button asChild variant="outline" className="h-11" disabled={uploading}>
            <label className="cursor-pointer">
              <Upload className="size-4" aria-hidden />{t('setup.company.uploadLogo')}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </Button>
          {logo && <Button variant="ghost" className="h-11" onClick={() => void removeLogo()}>{t('setup.company.removeLogo')}</Button>}
        </div>
      </div>
    </div>
  )
}

type Col = { key: string; label: string; kind?: 'text' | 'number' | 'bool'; required?: boolean; max?: number }
type Row = { id: string } & Record<string, unknown>

const toDb = (col: Col, raw: string | boolean): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (col.kind === 'bool') return { ok: true, value: Boolean(raw) }
  const s = String(raw).trim()
  if (col.kind === 'number') {
    if (!s) return { ok: true, value: null }
    const n = Number(s)
    return Number.isInteger(n) && n >= 1 && n <= 240 ? { ok: true, value: n } : { ok: false, error: 'setup.types.validityInvalid' }
  }
  if (col.required && !s) return { ok: false, error: 'errors.required' }
  if (col.max && s.length > col.max) return { ok: false, error: 'errors.tooLong' }
  return { ok: true, value: s || null }
}

/** A small editable table: change a cell and it saves when you leave it. */
function EntityList({ table, cols, rows, onChange, empty }: {
  table: 'sites' | 'trades' | 'credential_types'; cols: Col[]; rows: Row[] | object[]; onChange: () => void; empty: string
}) {
  const { t } = useTranslation()
  const { org } = useAuth()
  const blank = () => Object.fromEntries(cols.map((c) => [c.key, c.kind === 'bool' ? true : ''])) as Record<string, string | boolean>
  const [draft, setDraft] = useState(blank)
  const [error, setError] = useState('')
  const list = rows as Row[]

  const save = async (id: string, col: Col, raw: string | boolean) => {
    const v = toDb(col, raw)
    if (!v.ok) { toast.error(t(v.error)); onChange(); return }
    const { error } = await supabase.from(table).update({ [col.key]: v.value }).eq('id', id)
    if (error) toast.error(t(errorKey(error)))
    onChange()
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const out: Record<string, unknown> = { organisation_id: org!.id }
    for (const c of cols) {
      const v = toDb(c, draft[c.key])
      if (!v.ok) { setError(t(v.error)); document.getElementById(`new-${table}-${c.key}`)?.focus(); return }
      out[c.key] = v.value
    }
    const { error } = await supabase.from(table).insert(out)
    if (error) { setError(t(errorKey(error))); return }
    setDraft(blank()); setError(''); onChange()
  }
  const remove = async (id: string) => {
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) toast.error(t(errorKey(error)))
    onChange()
  }

  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>{cols.map((c) => <TableHead key={c.key}>{c.label}</TableHead>)}<TableHead className="w-12"><span className="sr-only">{t('common.actions')}</span></TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {!list.length && <TableRow><TableCell colSpan={cols.length + 1} className="py-6 text-center text-sm text-muted-foreground">{empty}</TableCell></TableRow>}
          {list.map((r) => (
            <TableRow key={r.id}>
              {cols.map((c) => (
                <TableCell key={c.key}>
                  {c.kind === 'bool'
                    ? <Switch checked={Boolean(r[c.key])} aria-label={`${c.label}: ${String(r[cols[0].key])}`} onCheckedChange={(v) => void save(r.id, c, v)} />
                    : <Input defaultValue={r[c.key] == null ? '' : String(r[c.key])} aria-label={`${c.label}: ${String(r[cols[0].key])}`} className="h-11 min-w-28"
                        inputMode={c.kind === 'number' ? 'numeric' : undefined} maxLength={c.max}
                        onBlur={(e) => { if (e.target.value !== String(r[c.key] ?? '')) void save(r.id, c, e.target.value) }} />}
                </TableCell>
              ))}
              <TableCell>
                <Confirm title={t('setup.deleteTitle', { name: String(r[cols[0].key]) })} description={t(`setup.deleteText.${table}`)} action={t('common.delete')} onConfirm={() => remove(r.id)}
                  trigger={<Button variant="ghost" size="icon" className="size-11" aria-label={t('setup.deleteLabel', { name: String(r[cols[0].key]) })}><Trash2 className="size-4" aria-hidden /></Button>} />
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            {cols.map((c) => (
              <TableCell key={c.key}>
                {c.kind === 'bool'
                  ? <Switch id={`new-${table}-${c.key}`} checked={Boolean(draft[c.key])} aria-label={`${t('setup.new')} ${c.label}`} onCheckedChange={(v) => setDraft({ ...draft, [c.key]: v })} />
                  : <Input id={`new-${table}-${c.key}`} form={`add-${table}`} value={String(draft[c.key])} placeholder={c.label} aria-label={`${t('setup.new')} ${c.label}`}
                      className="h-11 min-w-28" maxLength={c.max} inputMode={c.kind === 'number' ? 'numeric' : undefined}
                      onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />}
              </TableCell>
            ))}
            <TableCell>
              <form id={`add-${table}`} onSubmit={(e) => void add(e)}>
                <Button type="submit" size="icon" className="size-11" aria-label={t('setup.add')}><Plus className="size-4" aria-hidden /></Button>
              </form>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      {error && <p role="alert" className="px-4 py-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** Which credentials each trade needs on a site. */
function Requirements({ d, onChange }: { d: OrgData; onChange: () => void }) {
  const { t } = useTranslation()
  const { org } = useAuth()
  const [siteId, setSiteId] = useState(d.sites[0]?.id ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  if (!d.sites.length || !d.trades.length || !d.types.length) return <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">{t('setup.requirements.needAll')}</p>
  const site = d.sites.find((s) => s.id === siteId) ? siteId : d.sites[0].id
  const has = (trade: string, type: string) => d.requirements.some((r) => r.site_id === site && r.trade_id === trade && r.credential_type_id === type)

  const toggle = async (trade: string, type: string, on: boolean) => {
    const key = `${trade}:${type}`
    setBusy(key)
    const row = { organisation_id: org!.id, site_id: site, trade_id: trade, credential_type_id: type }
    const { error } = on
      ? await supabase.from('requirements').insert(row)
      : await supabase.from('requirements').delete().match({ site_id: site, trade_id: trade, credential_type_id: type })
    if (error) toast.error(t(errorKey(error)))
    setBusy(null); onChange()
  }
  const copyTo = async (target: string) => {
    const rows = d.requirements.filter((r) => r.site_id === site).map((r) => ({ ...r, organisation_id: org!.id, site_id: target }))
    const { error } = await supabase.from('requirements').upsert(rows, { ignoreDuplicates: true })
    if (error) toast.error(t(errorKey(error))); else toast.success(t('setup.requirements.copied'))
    onChange()
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="req-site">{t('setup.requirements.site')}</Label>
          <Select value={site} onValueChange={setSiteId}>
            <SelectTrigger id="req-site" className="h-11 w-64"><SelectValue /></SelectTrigger>
            <SelectContent>{d.sites.map((s) => <SelectItem key={s.id} value={s.id} className="min-h-11">{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {d.sites.length > 1 && (
          <Select value="" onValueChange={(v) => void copyTo(v)}>
            <SelectTrigger className="h-11 w-64" aria-label={t('setup.requirements.copy')}><SelectValue placeholder={t('setup.requirements.copy')} /></SelectTrigger>
            <SelectContent>{d.sites.filter((s) => s.id !== site).map((s) => <SelectItem key={s.id} value={s.id} className="min-h-11">{s.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
      <p className="mb-3 text-sm text-muted-foreground">{t('setup.requirements.help')}</p>
      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('setup.requirements.caption', { site: d.sites.find((s) => s.id === site)?.name })}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="p-3 text-left font-medium">{t('setup.requirements.trade')}</th>
              {d.types.map((ty) => <th key={ty.id} scope="col" className="p-3 text-center font-medium">{ty.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.trades.map((tr) => (
              <tr key={tr.id} className="border-b last:border-0">
                <th scope="row" className="p-3 text-left font-medium">{tr.name}</th>
                {d.types.map((ty) => (
                  <td key={ty.id} className="text-center">
                    <label className="inline-grid size-11 cursor-pointer place-items-center">
                      <Checkbox checked={has(tr.id, ty.id)} disabled={busy === `${tr.id}:${ty.id}`}
                        aria-label={t('setup.requirements.cell', { trade: tr.name, type: ty.name })}
                        onCheckedChange={(v) => void toggle(tr.id, ty.id, v === true)} />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type Member = { user_id: string; role: Role; display_name: string | null }
type Invite = { id: string; email: string | null; role: Role; token: string; locale: string; expires_at: string; accepted_at: string | null }
const ROLES: Role[] = ['worker', 'checker', 'manager', 'admin']
const inviteLink = (i: Pick<Invite, 'locale' | 'token'>) => `${location.origin}/${i.locale}/invite/${i.token}`

function People() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { org, session } = useAuth()
  const copy = useCopy()
  const [role, setRole] = useState<Role>('worker')
  const [email, setEmail] = useState('')
  const [locale, setLocale] = useState(lng ?? 'en')
  const [fresh, setFresh] = useState<string | null>(null)
  const q = useAsync(async () => {
    const [members, invites] = await Promise.all([
      must(supabase.from('memberships').select('user_id, role, display_name').order('created_at')),
      must(supabase.from('invites').select('id, email, role, token, locale, expires_at, accepted_at').is('accepted_at', null).order('created_at', { ascending: false })),
    ])
    return { members: members as Member[], invites: invites as Invite[] }
  }, [])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    const mail = email.trim()
    if (mail && !z.email().safeParse(mail).success) { toast.error(t('errors.email')); return }
    const { data, error } = await supabase.from('invites')
      .insert({ organisation_id: org!.id, role, email: mail || null, locale, created_by: session!.user.id }).select('token, locale').single()
    if (error) { toast.error(t(errorKey(error))); return }
    const link = inviteLink(data)
    setFresh(link); setEmail(''); q.reload()
    void copy(link)
  }
  const changeRole = async (m: Member, r: Role) => {
    const { error } = await supabase.from('memberships').update({ role: r }).eq('user_id', m.user_id)
    if (error) toast.error(t(errorKey(error))); else toast.success(t('common.saved'))
    q.reload()
  }
  const removeMember = async (m: Member) => {
    const { error } = await supabase.from('memberships').delete().eq('user_id', m.user_id)
    if (error) toast.error(t(errorKey(error)))
    q.reload()
  }
  const revoke = async (i: Invite) => {
    const { error } = await supabase.from('invites').delete().eq('id', i.id)
    if (error) toast.error(t(errorKey(error)))
    q.reload()
  }

  return (
    <div className="grid gap-8">
      <section aria-labelledby="invite-h">
        <h2 id="invite-h" className="mb-1 font-semibold">{t('setup.people.inviteTitle')}</h2>
        <p className="mb-3 text-sm text-muted-foreground">{t('setup.people.inviteHelp')}</p>
        <form onSubmit={(e) => void create(e)} className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="inv-role">{t('setup.people.role')}</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger id="inv-role" className="h-11 w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} className="min-h-11">{t(`roles.${r}`)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid min-w-60 flex-1 gap-1.5">
            <Label htmlFor="inv-email">{t('setup.people.email')}</Label>
            <Input id="inv-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" placeholder={t('setup.people.emailOptional')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="inv-lang">{t('setup.people.language')}</Label>
            <Select value={locale} onValueChange={setLocale}>
              <SelectTrigger id="inv-lang" className="h-11 w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{LANGUAGES.map((l) => <SelectItem key={l.code} value={l.code} lang={l.code} className="min-h-11">{l.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button type="submit" className="h-11"><Link2 className="size-4" aria-hidden />{t('setup.people.createLink')}</Button>
        </form>
        {fresh && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-clear/40 bg-clear/10 p-3 text-sm" role="status">
            <span className="font-medium">{t('setup.people.linkReady')}</span>
            <code className="min-w-0 flex-1 truncate font-mono text-xs">{fresh}</code>
            <Button variant="outline" className="h-11" onClick={() => void copy(fresh)}><Copy className="size-4" aria-hidden />{t('common.copy')}</Button>
          </div>
        )}
      </section>

      <section aria-labelledby="pending-h">
        <h2 id="pending-h" className="mb-3 font-semibold">{t('setup.people.pending')}</h2>
        {!q.data ? <RowsSkeleton rows={2} /> : !q.data.invites.length ? <p className="text-sm text-muted-foreground">{t('setup.people.noPending')}</p> : (
          <ul className="divide-y rounded-md border bg-card">
            {q.data.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <span className="font-medium">{t(`roles.${i.role}`)}</span>
                <span className="text-muted-foreground">{i.email ?? t('setup.people.anyone')}</span>
                <span className="text-muted-foreground">{t('setup.people.expires', { date: formatDate(i.expires_at) })}</span>
                <span className="ml-auto flex gap-1">
                  <Button variant="outline" className="h-11" onClick={() => void copy(inviteLink(i))}><Copy className="size-4" aria-hidden />{t('setup.people.copyLink')}</Button>
                  <Confirm title={t('setup.people.revokeTitle')} description={t('setup.people.revokeText')} action={t('setup.people.revoke')} onConfirm={() => revoke(i)}
                    trigger={<Button variant="ghost" className="h-11">{t('setup.people.revoke')}</Button>} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="members-h">
        <h2 id="members-h" className="mb-3 font-semibold">{t('setup.people.members')}</h2>
        {!q.data ? <RowsSkeleton rows={3} /> : (
          <ul className="divide-y rounded-md border bg-card">
            {q.data.members.map((m) => {
              const me = m.user_id === session?.user.id
              const name = m.display_name ?? t('setup.people.unnamed')
              return (
                <li key={m.user_id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{name}{me && <span className="ml-2 text-muted-foreground">({t('setup.people.you')})</span>}</span>
                  {me ? <span className="text-muted-foreground">{t(`roles.${m.role}`)}</span> : (
                    <>
                      <Select value={m.role} onValueChange={(v) => void changeRole(m, v as Role)}>
                        <SelectTrigger className="h-11 w-36" aria-label={t('setup.people.roleOf', { name })}><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} className="min-h-11">{t(`roles.${r}`)}</SelectItem>)}</SelectContent>
                      </Select>
                      <Confirm title={t('setup.people.removeTitle', { name })} description={t('setup.people.removeText')} action={t('setup.people.remove')} onConfirm={() => removeMember(m)}
                        trigger={<Button variant="ghost" size="icon" className="size-11" aria-label={t('setup.people.removeLabel', { name })}><Trash2 className="size-4" aria-hidden /></Button>} />
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

/** A company-wide join code, also as a printable QR poster for the site office. */
function JoinCode({ org }: { org: Organisation }) {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { refresh } = useAuth()
  const copy = useCopy()
  const regenerate = async () => {
    const { error } = await supabase.rpc('regenerate_join_code')
    if (error) { toast.error(t(errorKey(error))); return }
    await refresh()
    toast.success(t('setup.join.regenerated'))
  }
  if (!org.join_code) return (
    <div className="rounded-md border border-dashed p-6 text-sm">
      <p className="mb-3 text-muted-foreground">{t('setup.join.none')}</p>
      <Button className="h-11" onClick={() => void regenerate()}>{t('setup.join.create')}</Button>
    </div>
  )
  const code = `${org.join_code.slice(0, 4)}-${org.join_code.slice(4)}`
  const link = `${location.origin}/${lng}/join/${org.join_code}`
  const qr = qrPath(link)
  const qrSvg = (cls: string) => (
    <svg viewBox={`0 0 ${qr.modules} ${qr.modules}`} className={cls} role="img" aria-label={t('setup.join.qrAlt')} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" /><path d={qr.d} fill="#0E1116" />
    </svg>
  )

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
      {qrSvg('w-56 rounded-md border')}
      <div className="grid content-start gap-3">
        <p className="text-sm text-muted-foreground">{t('setup.join.help')}</p>
        <p className="font-mono text-3xl font-bold tracking-widest">{code}</p>
        <code className="truncate font-mono text-xs text-muted-foreground">{link}</code>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" onClick={() => void copy(link)}><Copy className="size-4" aria-hidden />{t('setup.join.copy')}</Button>
          <Button variant="outline" className="h-11" onClick={() => window.print()}><Printer className="size-4" aria-hidden />{t('setup.join.print')}</Button>
          <Confirm title={t('setup.join.regenTitle')} description={t('setup.join.regenText')} action={t('setup.join.regen')} onConfirm={regenerate}
            trigger={<Button variant="ghost" className="h-11"><RefreshCw className="size-4" aria-hidden />{t('setup.join.regen')}</Button>} />
        </div>
      </div>
      <div className="print-area hidden flex-col items-center justify-center gap-8 bg-white p-16 text-center text-[#0E1116]">
        {org.logo_path ? <img src={logoUrl(org.logo_path)!} alt="" className="max-h-24" /> : <p className="text-3xl font-bold" style={{ color: safeAccent(org.accent) }}>{org.name}</p>}
        <h2 className="text-5xl font-bold">{t('setup.join.posterTitle', { name: org.name })}</h2>
        <p className="max-w-lg text-xl">{t('setup.join.posterText')}</p>
        {qrSvg('w-[110mm]')}
        <p className="text-lg">{t('setup.join.posterCode', { site: location.host })}</p>
        <p className="font-mono text-5xl font-bold tracking-widest">{code}</p>
        <p className="mt-auto flex items-center gap-2 text-sm text-[#5B6472]"><LogoMark className="size-5" /> Passwerk</p>
      </div>
    </div>
  )
}
