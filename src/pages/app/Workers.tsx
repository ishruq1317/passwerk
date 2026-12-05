import { Search, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { RowsSkeleton } from '@/components/Skeletons'
import { StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/lib/auth'
import { complianceFor, loadOrgData, type Trade } from '@/lib/data'
import { Field, TextField, useZodForm } from '@/lib/form'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/useAsync'

const FILTERS = ['all', 'clear', 'expiring', 'blocked', 'suspended', 'nocard'] as const

export default function Workers() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { role } = useAuth()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const filter = (params.get('filter') ?? 'all') as (typeof FILTERS)[number]
  const q = useAsync(loadOrgData, [])
  const d = q.data

  const rows = (d?.workers ?? []).map((w) => {
    const card = d!.cards.find((c) => c.worker_id === w.id)
    return { w, card, status: card ? complianceFor(w, d!).status : null, trade: d!.trades.find((x) => x.id === w.trade_id)?.name }
  }).filter((r) =>
    (filter === 'all' || (filter === 'nocard' ? !r.card : r.status === filter)) &&
    (!query || `${r.w.full_name} ${r.w.employer ?? ''} ${r.card?.id_number ?? ''} ${r.trade ?? ''}`.toLowerCase().includes(query.toLowerCase())))

  return (
    <div>
      <PageHeader title={t('workers.title')} description={t('workers.subtitle')}
        actions={role === 'admin' && d && <AddWorker trades={d.trades} onAdded={(id) => id && q.reload()} />} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('workers.search')} aria-label={t('workers.search')} className="h-11 pl-9" />
        </div>
        <Select value={filter} onValueChange={(v) => setParams(v === 'all' ? {} : { filter: v })}>
          <SelectTrigger className="h-11 w-48" aria-label={t('workers.filter')}><SelectValue /></SelectTrigger>
          <SelectContent>{FILTERS.map((f) => <SelectItem key={f} value={f} className="min-h-11">{t(`workers.filters.${f}`)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {q.loading && !d ? <RowsSkeleton /> : !d?.workers.length ? (
        <EmptyState icon={Users} title={t('workers.emptyTitle')} text={t('workers.emptyText')}
          action={role === 'admin' && <Button asChild className="h-11"><Link to={`/${lng}/app/setup?tab=people`}>{t('workers.invite')}</Link></Button>} />
      ) : !rows.length ? (
        <EmptyState icon={Search} title={t('workers.noMatchTitle')} text={t('workers.noMatchText')}
          action={<Button variant="outline" className="h-11" onClick={() => { setQuery(''); setParams({}) }}>{t('workers.clearFilters')}</Button>} />
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('workers.name')}</TableHead>
                <TableHead>{t('workers.trade')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('workers.employer')}</TableHead>
                <TableHead className="hidden lg:table-cell">{t('workers.type')}</TableHead>
                <TableHead>{t('workers.card')}</TableHead>
                <TableHead>{t('workers.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ w, card, status, trade }) => (
                <TableRow key={w.id}>
                  <TableCell><Link to={`/${lng}/app/workers/${w.id}`} className="inline-block py-2 font-medium hover:underline">{w.full_name}</Link></TableCell>
                  <TableCell>{trade ?? '—'}</TableCell>
                  <TableCell className="hidden md:table-cell">{w.employer ?? '—'}</TableCell>
                  <TableCell className="hidden lg:table-cell">{t(`workerType.${w.worker_type}`)}</TableCell>
                  <TableCell className="font-mono text-xs">{card?.id_number ?? t('workers.noCard')}</TableCell>
                  <TableCell>{status ? <StatusChip status={status} /> : <span className="text-sm text-muted-foreground">—</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

const addSchema = z.object({
  full_name: z.string().trim().min(2, 'v.nameMin').max(120, 'v.tooLong'),
  email: z.union([z.literal(''), z.email('v.email')]),
  employer: z.string().trim().max(120, 'v.tooLong'),
  trade_id: z.string(),
  worker_type: z.enum(['employee', 'contractor', 'visitor']),
})

/** Admins can add a worker without an account (e.g. to print a card); workers can still join later by invite. */
function AddWorker({ trades, onAdded }: { trades: Trade[]; onAdded: (id: string | null) => void }) {
  const { t } = useTranslation()
  const { org } = useAuth()
  const { lng } = useParams()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const form = useZodForm(addSchema, { full_name: '', email: '', employer: '', trade_id: '', worker_type: 'contractor' })
  const submit = form.submit(async (v) => {
    const { data, error } = await supabase.from('worker_profiles').insert({
      organisation_id: org!.id, full_name: v.full_name, email: v.email || null, employer: v.employer || null, trade_id: v.trade_id || null, worker_type: v.worker_type,
    }).select('id').single()
    if (error) { toast.error(t('errors.generic')); return }
    setOpen(false); onAdded(data.id)
    navigate(`/${lng}/app/workers/${data.id}`)
  })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="h-11"><UserPlus className="size-4" aria-hidden />{t('workers.add')}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('workers.addTitle')}</DialogTitle><DialogDescription>{t('workers.addHelp')}</DialogDescription></DialogHeader>
        <form id="add-worker" onSubmit={submit} noValidate className="grid gap-4">
          <TextField form={form} name="full_name" label={t('join.fullName')} autoComplete="off" />
          <TextField form={form} name="email" label={t('workers.emailOptional')} type="email" autoComplete="off" />
          <TextField form={form} name="employer" label={t('profile.employer')} autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <Field id="trade_id" label={t('profile.trade')}>
              <Select value={String(form.values.trade_id) || 'none'} onValueChange={(v) => form.set('trade_id', v === 'none' ? '' : v)}>
                <SelectTrigger id="trade_id" className="h-11 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="min-h-11">{t('profile.noTrade')}</SelectItem>
                  {trades.map((x) => <SelectItem key={x.id} value={x.id} className="min-h-11">{x.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field id="worker_type" label={t('workers.type')}>
              <Select value={String(form.values.worker_type)} onValueChange={(v) => form.set('worker_type', v)}>
                <SelectTrigger id="worker_type" className="h-11 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{(['employee', 'contractor', 'visitor'] as const).map((x) => <SelectItem key={x} value={x} className="min-h-11">{t(`workerType.${x}`)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" className="h-11" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button type="submit" form="add-worker" className="h-11" disabled={form.busy}>{t('workers.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
