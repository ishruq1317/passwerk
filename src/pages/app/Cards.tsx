import { CreditCard, Loader2, Printer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { RowsSkeleton } from '@/components/Skeletons'
import { StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/lib/auth'
import { cardData, complianceFor, fileUrl, loadOrgData } from '@/lib/data'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/useAsync'

/** All live cards; select any to print an A4 sheet of eight per page. */
export default function Cards() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { org, role } = useAuth()
  const q = useAsync(loadOrgData, [])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const d = q.data
  const rows = (d?.cards ?? []).map((c) => ({ c, w: d!.workers.find((w) => w.id === c.worker_id)! })).filter((r) => r.w)
    .sort((a, b) => a.w.full_name.localeCompare(b.w.full_name))
  const all = rows.length > 0 && selected.size === rows.length
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const print = async () => {
    setBusy(true)
    try {
      const chosen = rows.filter((r) => selected.has(r.c.id))
      // Tokens are readable by admins only; managers print cards without the QR.
      const { data: tokens } = await supabase.from('card_tokens').select('card_id, token').in('card_id', chosen.map((r) => r.c.id))
      const datas = await Promise.all(chosen.map(async ({ c, w }) => cardData(w, org!, {
        card: c, token: tokens?.find((x) => x.card_id === c.id)?.token ?? null,
        trade: d!.trades.find((x) => x.id === w.trade_id)?.name, photoUrl: w.photo_status === 'approved' ? await fileUrl('photos', w.photo_path) : null,
      })))
      const { downloadSheet } = await import('@/components/card/export')
      await downloadSheet(datas)
    } catch { toast.error(t('errors.generic')) } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title={t('cards.title')} description={t('cards.subtitle')}
        actions={<Button className="h-11" disabled={!selected.size || busy} onClick={print}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Printer className="size-4" aria-hidden />}{t('cards.printSheet', { count: selected.size })}
        </Button>} />
      {role === 'manager' && <p className="mb-3 text-sm text-muted-foreground">{t('cards.managerNote')}</p>}
      {q.loading && !d ? <RowsSkeleton /> : !rows.length ? (
        <EmptyState icon={CreditCard} title={t('cards.emptyTitle')} text={t('cards.emptyText')}
          action={<Button asChild className="h-11"><Link to={`/${lng}/app/workers`}>{t('cards.goWorkers')}</Link></Button>} />
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12"><Checkbox checked={all} onCheckedChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.c.id)))} aria-label={t('cards.selectAll')} className="size-5" /></TableHead>
                <TableHead>{t('workers.card')}</TableHead>
                <TableHead>{t('workers.name')}</TableHead>
                <TableHead>{t('cards.cardStatus')}</TableHead>
                <TableHead>{t('workers.status')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('card.validUntil')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ c, w }) => (
                <TableRow key={c.id} data-state={selected.has(c.id) ? 'selected' : undefined}>
                  <TableCell><Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} aria-label={t('cards.select', { name: w.full_name })} className="size-5" /></TableCell>
                  <TableCell className="font-mono text-xs">{c.id_number}</TableCell>
                  <TableCell><Link className="inline-block py-2 font-medium hover:underline" to={`/${lng}/app/workers/${w.id}`}>{w.full_name}</Link></TableCell>
                  <TableCell>{t(`card.status.${c.status}`)}</TableCell>
                  <TableCell><StatusChip status={complianceFor(w, d!).status} /></TableCell>
                  <TableCell className="hidden md:table-cell">{formatDate(c.valid_until)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
