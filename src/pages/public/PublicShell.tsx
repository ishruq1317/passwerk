import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Footer } from '@/components/Footer'
import { LanguageMenu } from '@/components/LanguageMenu'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'

export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { lng = 'en' } = useParams()
  const { session } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
          <Link to={`/${lng}`} className="rounded focus-visible:outline-2" aria-label={t('nav.home')}><Logo /></Link>
          <nav aria-label={t('nav.main')} className="flex items-center gap-1">
            <a href={`/${lng}#pricing`} className="hidden rounded px-3 py-2 text-sm hover:bg-accent sm:block">{t('nav.pricing')}</a>
            <a href={`/${lng}#faq`} className="hidden rounded px-3 py-2 text-sm hover:bg-accent sm:block">{t('nav.faq')}</a>
            <LanguageMenu compact className="hidden md:inline-flex" />
            <ThemeToggle />
            {session ? (
              <Button asChild className="h-10"><Link to={`/${lng}/app`}>{t('nav.openApp')}</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="h-10"><Link to={`/${lng}/login`}>{t('auth.signIn')}</Link></Button>
                <Button asChild className="hidden h-10 sm:inline-flex"><Link to={`/${lng}/signup`}>{t('nav.start')}</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
