import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { LogoMark } from '@/components/Logo'
import { LanguageMenu } from '@/components/LanguageMenu'
import { consent } from '@/lib/consent'
import { cn } from '@/lib/utils'

/** One small row: at most 56 px on desktop, 13 px muted text. May wrap to two rows on phones. */
export function Footer({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const { lng = i18n.language } = useParams()
  const link = 'rounded px-1 py-2 hover:text-foreground focus-visible:outline-2'
  return (
    <footer className={cn('border-t text-[13px] text-muted-foreground', className)}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:h-14 md:py-0">
        <div className="flex items-center gap-2">
          <LogoMark className="size-5" />
          <span>© {new Date().getFullYear()} Passwerk</span>
        </div>
        <nav aria-label={t('footer.label')} className="flex flex-wrap items-center gap-x-2">
          <Link className={link} to={`/${lng}/privacy`}>{t('legal.privacy')}</Link>
          <span aria-hidden>·</span>
          <Link className={link} to={`/${lng}/terms`}>{t('legal.terms')}</Link>
          <span aria-hidden>·</span>
          <Link className={link} to={`/${lng}/imprint`}>{t('legal.imprint')}</Link>
          <span aria-hidden>·</span>
          <button type="button" className={cn(link, 'cursor-pointer')} onClick={() => consent.showPreferences()}>
            {t('footer.cookieSettings')}
          </button>
          <LanguageMenu compact className="h-9 text-[13px] text-muted-foreground" />
        </nav>
      </div>
    </footer>
  )
}
