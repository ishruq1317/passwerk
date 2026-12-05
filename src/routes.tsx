import { lazy, Suspense, useEffect, useReducer, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { createBrowserRouter, Navigate, Outlet, useLocation, useParams } from 'react-router'
import { useSwitchLanguage } from '@/components/LanguageMenu'
import { PageSkeleton } from '@/components/Skeletons'
import { Toaster } from '@/components/ui/sonner'
import { homeFor, RequireAuth, RequireRole, useAuth } from '@/lib/auth'
import { consent, onConsentChange, setLanguagePicker, startConsent, trackPageview } from '@/lib/consent'
import i18n, { detectLanguage, isLang } from '@/lib/i18n'
import { ErrorPage, NotFound } from '@/pages/public/ErrorPages'

const Landing = lazy(() => import('@/pages/public/Landing'))
const Legal = lazy(() => import('@/pages/public/Legal'))
const CookiePolicy = lazy(() => import('@/pages/public/CookiePolicy'))
const Verify = lazy(() => import('@/pages/public/Verify'))
const Login = lazy(() => import('@/pages/auth/Login'))
const Signup = lazy(() => import('@/pages/auth/Signup'))
const Account = lazy(() => import('@/pages/auth/AccountPages').then((m) => ({ default: m.ForgotPassword })))
const Reset = lazy(() => import('@/pages/auth/AccountPages').then((m) => ({ default: m.ResetPassword })))
const VerifyEmail = lazy(() => import('@/pages/auth/AccountPages').then((m) => ({ default: m.VerifyEmail })))
const Welcome = lazy(() => import('@/pages/auth/AccountPages').then((m) => ({ default: m.Welcome })))
const Join = lazy(() => import('@/pages/auth/AccountPages').then((m) => ({ default: m.Join })))
const AppLayout = lazy(() => import('@/pages/app/AppLayout'))
const Dashboard = lazy(() => import('@/pages/app/Dashboard'))
const Workers = lazy(() => import('@/pages/app/Workers'))
const WorkerDetail = lazy(() => import('@/pages/app/WorkerDetail'))
const Setup = lazy(() => import('@/pages/app/Setup'))
const Reviews = lazy(() => import('@/pages/app/Reviews'))
const Cards = lazy(() => import('@/pages/app/Cards'))
const AccessLog = lazy(() => import('@/pages/app/AccessLog'))
const Scanner = lazy(() => import('@/pages/app/Scanner'))
const MyCard = lazy(() => import('@/pages/app/MyCard'))
const Present = lazy(() => import('@/pages/app/MyCard').then((m) => ({ default: m.Present })))
const MyProfile = lazy(() => import('@/pages/app/MyProfile'))
const Settings = lazy(() => import('@/pages/app/Settings'))
const Notifications = lazy(() => import('@/pages/app/Notifications'))

const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<PageSkeleton />}>{children}</Suspense>

// Gate screens: the banner stays collapsed to a small link so it never covers a check.
const QUIET = /^\/(v\/|[a-z]{2}\/app\/scan|[a-z]{2}\/app\/card\/present)/

function Root() {
  const loc = useLocation()
  const { t } = useTranslation()
  const switchLang = useSwitchLanguage()
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const quiet = QUIET.test(loc.pathname)
  useEffect(() => setLanguagePicker(switchLang))
  useEffect(() => {
    const [, first] = loc.pathname.split('/')
    startConsent(isLang(first) ? first : detectLanguage())
    return onConsentChange(rerender)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (consent.hasChoice()) return
    if (quiet) consent.hideBanner()
    else consent.showBanner()
  }, [quiet, loc.pathname])
  useEffect(() => trackPageview(), [loc.pathname])
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2">
        {t('common.skip')}
      </a>
      <Outlet />
      {quiet && !consent.hasChoice() && (
        <button type="button" onClick={() => consent.showPreferences()}
          className="fixed bottom-1 left-1 z-40 rounded bg-background/90 px-2 py-1 text-xs text-muted-foreground underline">
          {t('footer.cookieSettings')}
        </button>
      )}
      <Toaster position="top-center" />
    </>
  )
}

function LocaleLayout() {
  const { lng } = useParams()
  const loc = useLocation()
  useEffect(() => {
    if (!isLang(lng)) return
    void i18n.changeLanguage(lng)
    document.documentElement.lang = lng
    void consent.setLanguage(lng)
  }, [lng])
  if (!isLang(lng)) return <Navigate to={`/${detectLanguage()}${loc.pathname}${loc.search}`} replace />
  return <S><Outlet /></S>
}

function VerifyLayout() {
  useEffect(() => {
    const lang = detectLanguage()
    void i18n.changeLanguage(lang)
    document.documentElement.lang = lang
  }, [])
  return <S><Outlet /></S>
}

function AppHome() {
  const { role } = useAuth()
  const { lng } = useParams()
  return <Navigate to={`/${lng}/app/${homeFor(role)}`} replace />
}

const staff = ['admin', 'manager'] as const
const guard = (roles: readonly ('admin' | 'manager' | 'checker' | 'worker')[], el: ReactNode) => <RequireRole roles={[...roles]}>{el}</RequireRole>

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <Navigate to={`/${detectLanguage()}`} replace /> },
      { path: '/v/:token', element: <VerifyLayout />, children: [{ index: true, element: <Verify /> }] },
      {
        path: '/:lng',
        element: <LocaleLayout />,
        children: [
          { index: true, element: <Landing /> },
          { path: 'privacy', element: <Legal page="privacy" /> },
          { path: 'terms', element: <Legal page="terms" /> },
          { path: 'imprint', element: <Legal page="imprint" /> },
          { path: 'cookies', element: <CookiePolicy /> },
          { path: 'login', element: <Login /> },
          { path: 'signup', element: <Signup /> },
          { path: 'forgot-password', element: <Account /> },
          { path: 'reset-password', element: <Reset /> },
          { path: 'verify-email', element: <VerifyEmail /> },
          { path: 'welcome', element: <Welcome /> },
          { path: 'join/:code', element: <Join kind="code" /> },
          { path: 'invite/:code', element: <Join kind="invite" /> },
          { path: 'app/card/present', element: <RequireAuth><S><Present /></S></RequireAuth> },
          {
            path: 'app',
            element: <RequireAuth><AppLayout /></RequireAuth>,
            children: [
              { index: true, element: <AppHome /> },
              { path: 'dashboard', element: guard(staff, <Dashboard />) },
              { path: 'workers', element: guard(staff, <Workers />) },
              { path: 'workers/:id', element: guard(staff, <WorkerDetail />) },
              { path: 'setup', element: guard(['admin'], <Setup />) },
              { path: 'reviews', element: guard(staff, <Reviews />) },
              { path: 'cards', element: guard(staff, <Cards />) },
              { path: 'access-log', element: guard(['admin', 'manager', 'checker'], <AccessLog />) },
              { path: 'scan', element: guard(['admin', 'manager', 'checker'], <Scanner />) },
              { path: 'card', element: guard(['worker'], <MyCard />) },
              { path: 'profile', element: guard(['worker'], <MyProfile />) },
              { path: 'history', element: guard(['worker'], <AccessLog />) },
              { path: 'settings', element: <Settings /> },
              { path: 'notifications', element: <Notifications /> },
              { path: '*', element: <NotFound inApp /> },
            ],
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])
