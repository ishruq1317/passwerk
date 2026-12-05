import {
  Bell, ClipboardCheck, CreditCard, FileClock, History, IdCard, LayoutDashboard, LogOut, Menu, ScanLine, Search, Settings as Cog, SlidersHorizontal, UserRound, Users,
} from 'lucide-react'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { CommandPalette } from '@/components/CommandPalette'
import { LanguageMenu } from '@/components/LanguageMenu'
import { Logo } from '@/components/Logo'
import { PageSkeleton } from '@/components/Skeletons'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth, type Role } from '@/lib/auth'
import { consent } from '@/lib/consent'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type Item = { to: string; label: string; icon: typeof Bell; roles: Role[]; badge?: 'reviews' }
const ITEMS: Item[] = [
  { to: 'dashboard', label: 'nav.dashboard', icon: LayoutDashboard, roles: ['admin', 'manager'] },
  { to: 'scan', label: 'nav.scan', icon: ScanLine, roles: ['checker', 'admin', 'manager'] },
  { to: 'card', label: 'nav.myCard', icon: IdCard, roles: ['worker'] },
  { to: 'profile', label: 'nav.profile', icon: UserRound, roles: ['worker'] },
  { to: 'history', label: 'nav.history', icon: History, roles: ['worker'] },
  { to: 'workers', label: 'nav.workers', icon: Users, roles: ['admin', 'manager'] },
  { to: 'reviews', label: 'nav.reviews', icon: ClipboardCheck, roles: ['admin', 'manager'], badge: 'reviews' },
  { to: 'cards', label: 'nav.cards', icon: CreditCard, roles: ['admin', 'manager'] },
  { to: 'access-log', label: 'nav.accessLog', icon: FileClock, roles: ['admin', 'manager', 'checker'] },
  { to: 'setup', label: 'nav.setup', icon: SlidersHorizontal, roles: ['admin'] },
  { to: 'notifications', label: 'nav.notifications', icon: Bell, roles: ['admin', 'manager', 'checker', 'worker'] },
  { to: 'settings', label: 'nav.settings', icon: Cog, roles: ['admin', 'manager', 'checker', 'worker'] },
]

/** Live counts for the sidebar: pending reviews and unread notices. */
function useCounts(role: Role | null, path: string) {
  const [counts, setCounts] = useState({ reviews: 0, unread: 0 })
  useEffect(() => {
    let live = true
    const staff = role === 'admin' || role === 'manager'
    Promise.all([
      staff ? supabase.from('credentials').select('id', { count: 'exact', head: true }).eq('status', 'pending') : Promise.resolve({ count: 0 }),
      staff ? supabase.from('worker_profiles').select('id', { count: 'exact', head: true }).eq('photo_status', 'pending') : Promise.resolve({ count: 0 }),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
    ]).then(([c, p, n]) => live && setCounts({ reviews: (c.count ?? 0) + (p.count ?? 0), unread: n.count ?? 0 }))
    return () => { live = false }
  }, [role, path])
  return counts
}

function Nav({ onNavigate, counts }: { onNavigate?: () => void; counts: { reviews: number; unread: number } }) {
  const { t } = useTranslation()
  const { role } = useAuth()
  const { lng } = useParams()
  return (
    <nav aria-label={t('nav.app')} className="grid gap-0.5">
      {ITEMS.filter((i) => role && i.roles.includes(role)).map((i) => {
        const n = i.badge === 'reviews' ? counts.reviews : i.to === 'notifications' ? counts.unread : 0
        return (
          <NavLink key={i.to} to={`/${lng}/app/${i.to}`} onClick={onNavigate}
            className={({ isActive }) => cn('flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-accent', isActive && 'bg-accent text-foreground')}>
            <i.icon className="size-4 text-muted-foreground" aria-hidden />
            <span className="flex-1">{t(i.label)}</span>
            {n > 0 && <Badge variant="secondary" className="tabular-nums" aria-label={t('nav.countLabel', { count: n })}>{n}</Badge>}
          </NavLink>
        )
      })}
    </nav>
  )
}

function SidebarFooter({ gate }: { gate: boolean }) {
  const { t } = useTranslation()
  const { lng } = useParams()
  if (gate) return null // gate screens have no footer
  return (
    <div className="mt-auto space-y-1 border-t pt-3 text-[13px] text-muted-foreground">
      <div className="flex flex-wrap gap-x-2 px-3">
        <Link className="py-1.5 hover:text-foreground" to={`/${lng}/privacy`}>{t('legal.privacy')}</Link>·
        <Link className="py-1.5 hover:text-foreground" to={`/${lng}/terms`}>{t('legal.terms')}</Link>·
        <Link className="py-1.5 hover:text-foreground" to={`/${lng}/imprint`}>{t('legal.imprint')}</Link>·
        <button type="button" className="py-1.5 hover:text-foreground" onClick={() => consent.showPreferences()}>{t('footer.cookieSettings')}</button>
      </div>
      <p className="px-3">© {new Date().getFullYear()} Passwerk</p>
    </div>
  )
}

export default function AppLayout() {
  const { t } = useTranslation()
  const { org, role } = useAuth()
  const { lng } = useParams()
  const loc = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const counts = useCounts(role, loc.pathname)
  const gate = loc.pathname.endsWith('/app/scan')

  const signOut = async () => {
    await supabase.auth.signOut()
    navigate(`/${lng}/login`, { replace: true })
  }

  const brand: ReactNode = (
    <div className="px-3 pb-3">
      <Link to={`/${lng}/app`} className="rounded focus-visible:outline-2"><Logo /></Link>
      {org && (
        <p className="mt-2 flex items-center gap-2 truncate text-sm text-muted-foreground">
          <span className="truncate">{org.name}</span>
          {org.is_sandbox && <Badge variant="outline">{t('demo.badge')}</Badge>}
        </p>
      )}
    </div>
  )

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-card p-3 md:flex">
        {brand}
        <Nav counts={counts} />
        <SidebarFooter gate={gate} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label={t('nav.openMenu')}><Menu className="size-5" aria-hidden /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col p-3">
              <SheetTitle className="sr-only">{t('nav.app')}</SheetTitle>
              {brand}
              <Nav counts={counts} onNavigate={() => setOpen(false)} />
              <SidebarFooter gate={false} />
            </SheetContent>
          </Sheet>
          <Button variant="outline" className="h-10 flex-1 justify-start gap-2 text-muted-foreground sm:max-w-xs" onClick={() => setPalette(true)}>
            <Search className="size-4" aria-hidden />
            <span className="truncate">{t('palette.trigger')}</span>
            <kbd className="ml-auto hidden rounded border px-1.5 font-mono text-[11px] sm:inline">Ctrl K</kbd>
          </Button>
          <div className="ml-auto flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" className="relative size-10" aria-label={t('nav.notificationsCount', { count: counts.unread })}>
              <Link to={`/${lng}/app/notifications`}>
                <Bell className="size-4" aria-hidden />
                {counts.unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" aria-hidden />}
              </Link>
            </Button>
            <ThemeToggle />
            <LanguageMenu compact className="hidden sm:inline-flex" />
            <Button variant="ghost" size="icon" className="size-10" onClick={signOut} aria-label={t('nav.signOut')}><LogOut className="size-4" aria-hidden /></Button>
          </div>
        </header>
        {org?.is_sandbox && !gate && (
          <div className="border-b bg-secondary px-4 py-2 text-sm md:px-6" role="note">
            {t('demo.notice')} <button type="button" className="text-link underline" onClick={signOut}>{t('demo.leave')}</button>
          </div>
        )}
        <main id="main" className={cn('flex-1', gate ? '' : 'p-4 md:p-6')}>
          <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        </main>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} items={ITEMS.filter((i) => role && i.roles.includes(role))} />
    </div>
  )
}
