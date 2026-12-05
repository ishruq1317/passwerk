import { CreditCard, MapPin, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

type Hit = { id: string; label: string; to: string; kind: 'worker' | 'site' | 'card' }

/** Ctrl/⌘ K: jump to a page, a worker, a site or a card. */
export function CommandPalette({ open, onOpenChange, items }: {
  open: boolean; onOpenChange: (v: boolean) => void; items: { to: string; label: string; icon: typeof UserRound }[]
}) {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { role } = useAuth()
  const navigate = useNavigate()
  const [hits, setHits] = useState<Hit[]>([])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); onOpenChange(!open) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open || (role !== 'admin' && role !== 'manager')) return
    Promise.all([
      supabase.from('worker_profiles').select('id, full_name').order('full_name').limit(500),
      supabase.from('sites').select('id, name').order('name'),
      supabase.from('cards').select('id, id_number, worker_id').neq('status', 'revoked').limit(500),
    ]).then(([w, s, c]) => setHits([
      ...(w.data ?? []).map((x) => ({ id: x.id, label: x.full_name, to: `workers/${x.id}`, kind: 'worker' as const })),
      ...(s.data ?? []).map((x) => ({ id: x.id, label: x.name, to: `access-log?site=${x.id}`, kind: 'site' as const })),
      ...(c.data ?? []).map((x) => ({ id: x.id, label: x.id_number, to: `workers/${x.worker_id}`, kind: 'card' as const })),
    ]))
  }, [open, role])

  const go = (to: string) => { onOpenChange(false); navigate(`/${lng}/app/${to}`) }
  const icon = { worker: UserRound, site: MapPin, card: CreditCard }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={t('palette.title')} description={t('palette.description')}>
      <CommandInput placeholder={t('palette.placeholder')} />
      <CommandList>
        <CommandEmpty>{t('palette.empty')}</CommandEmpty>
        <CommandGroup heading={t('palette.pages')}>
          {items.map((i) => (
            <CommandItem key={i.to} value={t(i.label)} onSelect={() => go(i.to)} className="min-h-11">
              <i.icon className="size-4" aria-hidden />{t(i.label)}
            </CommandItem>
          ))}
        </CommandGroup>
        {(['worker', 'site', 'card'] as const).map((kind) => {
          const list = hits.filter((h) => h.kind === kind)
          if (!list.length) return null
          const Icon = icon[kind]
          return (
            <CommandGroup key={kind} heading={t(`palette.${kind}s`)}>
              {list.map((h) => (
                <CommandItem key={h.kind + h.id} value={`${h.label} ${h.kind}`} onSelect={() => go(h.to)} className="min-h-11">
                  <Icon className="size-4" aria-hidden /><span className={kind === 'card' ? 'font-mono' : ''}>{h.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )
        })}
      </CommandList>
    </CommandDialog>
  )
}
