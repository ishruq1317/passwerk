import { Download, FileClock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { RowsSkeleton } from '@/components/Skeletons'
import { StatusChip, useReasonText } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/lib/auth'
import type { AccessEvent } from '@/lib/data'
import { formatDateTime, todayIso } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

const csvCell = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/** Who entered which site and when, the result and the checker. Workers see only their own history. */
export default function AccessLog() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { role, workerId } = useAuth()
  const own = useLocation().pathname.endsWith('/history')
  const [params] = useSearchParams()
  const weekAgo = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10)
  const [from, setFrom] = useState(weekAgo)
  const [to, setTo] = useState(todayIso())
  const [site, setSite] = useState(params.get('site') ?? 'all')
  const [result, setResult] = useState('all')
  const reasonText = useReasonText()

  const q = useAsync(async () => {
    let query = supabase.from('access_events').select('*')
      .gte('created_at', `${from}T00:00:00`).lte('created_at', `${to}T23:59:59.999`).order('created_at', { ascending: false }).limit(1000)
    if (own) query = query.eq('worker_id', workerId!)
    if (site !== 'all') query = query.eq('site_id', site)
    if (result !== 'all') query = query.eq('result', result)
    const [events, sites, workers] = await Promise.all([
      must(query),
      must(supabase.from('sites').select('id, name').order('name')),
      role === 'admin' || role === 'manager' ? must(supabase.from('worker_profiles').select('id, full_name')) : Promise.resolve([]),
    ])
    return { events: events as AccessEvent[], sites: sites as { id: string; name: string }[], workers: workers as { id: string; full_name: string }[] }
  }, [from, to, site, result, own, workerId, role])

  const d = q.data
  const siteName = (id: string | null) => d?.sites.find((s) => s.id === id)?.name ?? '—'
  const workerName = (id: string | null) => (own ? t('log.you') : d?.workers.find((w) => w.id === id)?.full_name ?? '—')

  const exportCsv = () => {
    if (!d) return
    const head = [t('log.time'), t('log.worker'), t('log.site'), t('log.direction'), t('log.result'), t('log.reasons'), t('log.checker')]
    const lines = d.events.map((e) => [
      e.created_at, workerName(e.worker_id), siteName(e.site_id), t(`log.dir.${e.direction}`), t(`status.${e.result}`),
      e.reasons.map(reasonText).join(' | '), e.checker_name ?? '',
    ].map(csvCell).join(','))
    const blob = new Blob(['﻿' + [head.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `passwerk-access-log-${from}-${to}.csv`; a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div>
      <PageHeader title={t(own ? 'log.historyTitle' : 'log.title')} description={t(own ? 'log.historySubtitle' : role === 'checker' ? 'log.checkerSubtitle' : 'log.subtitle')}
        actions={<Button variant="outline" className="h-11" onClick={exportCsv} disabled={!d?.events.length}><Download className="size-4" aria-hidden />{t('log.csv')}</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-1.5"><Label htmlFor="from">{t('log.from')}</Label><Input id="from" type="date" className="h-11" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label htmlFor="to">{t('log.to')}</Label><Input id="to" type="date" className="h-11" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
        <div className="grid gap-1.5">
          <Label htmlFor="site-f">{t('log.site')}</Label>
          <Select value={site} onValueChange={setSite}>
            <SelectTrigger id="site-f" className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="min-h-11">{t('log.allSites')}</SelectItem>
              {(d?.sites ?? []).map((s) => <SelectItem key={s.id} value={s.id} className="min-h-11">{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="result-f">{t('log.result')}</Label>
          <Select value={result} onValueChange={setResult}>
            <SelectTrigger id="result-f" className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="min-h-11">{t('log.allResults')}</SelectItem>
              {(['clear', 'expiring', 'blocked', 'suspended'] as const).map((r) => <SelectItem key={r} value={r} className="min-h-11">{t(`status.${r}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {q.loading && !d ? <RowsSkeleton /> : !d?.events.length ? (
        <EmptyState icon={FileClock} title={t('log.emptyTitle')} text={t(own ? 'log.emptyOwn' : 'log.emptyText')}
          action={!own && role !== 'worker' && <Button asChild className="h-11"><Link to={`/${lng}/app/scan`}>{t('log.goScan')}</Link></Button>} />
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('log.time')}</TableHead>
                {!own && <TableHead>{t('log.worker')}</TableHead>}
                <TableHead>{t('log.site')}</TableHead>
                <TableHead>{t('log.direction')}</TableHead>
                <TableHead>{t('log.result')}</TableHead>
                <TableHead className="hidden lg:table-cell">{t('log.reasons')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('log.checker')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{formatDateTime(e.created_at)}</TableCell>
                  {!own && <TableCell>{role === 'checker' ? '—' : <Link className="hover:underline" to={`/${lng}/app/workers/${e.worker_id}`}>{workerName(e.worker_id)}</Link>}</TableCell>}
                  <TableCell>{siteName(e.site_id)}</TableCell>
                  <TableCell>{t(`log.dir.${e.direction}`)}</TableCell>
                  <TableCell><StatusChip status={e.result} /></TableCell>
                  <TableCell className="hidden max-w-80 text-sm whitespace-normal lg:table-cell">{e.reasons.map(reasonText).join('; ') || '—'}</TableCell>
                  <TableCell className="hidden md:table-cell">{e.checker_name ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {d && d.events.length >= 1000 && <p className="mt-2 text-sm text-muted-foreground">{t('log.truncated')}</p>}
    </div>
  )
}
