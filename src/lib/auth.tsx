import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router'
import { PageSkeleton } from '@/components/Skeletons'
// Loaded on demand so the public pages render without the Supabase client in the first bundle.
const client = () => import('./supabase').then((m) => m.supabase)

export type Role = 'admin' | 'manager' | 'checker' | 'worker'
export interface Organisation {
  id: string
  name: string
  logo_path: string | null
  accent: string
  lost_card_contact: string | null
  join_code: string | null
  retention_months: number
  is_sandbox: boolean
}

interface AuthState {
  session: Session | null
  role: Role | null
  org: Organisation | null
  workerId: string | null
  loading: boolean
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthState>({ session: null, role: null, org: null, workerId: null, loading: true, refresh: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [data, setData] = useState<{ role: Role | null; org: Organisation | null; workerId: string | null; loaded: string | null }>({
    role: null, org: null, workerId: null, loaded: null,
  })

  useEffect(() => {
    let live = true
    let unsub = () => {}
    void client().then((sb) => {
      if (!live) return
      sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
      const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { setSession(s); setReady(true) })
      unsub = () => sub.subscription.unsubscribe()
    })
    return () => { live = false; unsub() }
  }, [])

  const userId = session?.user.id ?? null
  const seq = useRef(0)
  // Reads the user from the client, not from render: callers grab refresh() before sign-in and await it after.
  const load = useCallback(async () => {
    const n = ++seq.current
    const supabase = await client()
    const uid = (await supabase.auth.getSession()).data.session?.user.id ?? null
    if (!uid) { if (n === seq.current) setData({ role: null, org: null, workerId: null, loaded: null }); return }
    const { data: m } = await supabase.from('memberships').select('role, organisations(*)').eq('user_id', uid).maybeSingle()
    const { data: w } = await supabase.from('worker_profiles').select('id').eq('user_id', uid).maybeSingle()
    if (n !== seq.current) return // a newer load started (e.g. refresh after creating the company); its answer wins
    setData({
      role: (m?.role as Role) ?? null,
      org: (m?.organisations as unknown as Organisation) ?? null,
      workerId: w?.id ?? null,
      loaded: uid,
    })
  }, [])

  useEffect(() => { void load() }, [load, userId])

  const loading = !ready || (userId !== null && data.loaded !== userId)
  return (
    <Ctx.Provider value={{ session, role: data.role, org: data.org, workerId: data.workerId, loading, refresh: load }}>
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)

export const homeFor = (role: Role | null) =>
  role === 'checker' ? 'scan' : role === 'worker' ? 'card' : 'dashboard'

/** Protected routes send the visitor to /login?next=… and back again afterwards. */
export function RequireAuth({ children, needMembership = true }: { children: ReactNode; needMembership?: boolean }) {
  const { session, role, loading } = useAuth()
  const { lng } = useParams()
  const loc = useLocation()
  if (loading) return <PageSkeleton />
  if (!session) return <Navigate to={`/${lng}/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  if (needMembership && !role) return <Navigate to={`/${lng}/welcome`} replace />
  return <>{children}</>
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role } = useAuth()
  const { lng } = useParams()
  if (!role || !roles.includes(role)) return <Navigate to={`/${lng}/app/${homeFor(role)}`} replace />
  return <>{children}</>
}

/** Demo visitors get their own sandbox company: anonymous sign-in, then a copy of the demo data. */
export async function enterDemo(role: 'admin' | 'checker' | 'worker') {
  const supabase = await client()
  await supabase.auth.signOut()
  const { error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  const { error: e2 } = await supabase.rpc('create_demo_sandbox', { p_role: role })
  if (e2) throw e2
}
