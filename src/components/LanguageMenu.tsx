import { Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import i18n, { isLang, LANGUAGES, rememberLanguage, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** Switches the whole site: pages with a locale prefix change URL, others change in place. */
export function useSwitchLanguage() {
  const loc = useLocation()
  const navigate = useNavigate()
  return (lang: Lang) => {
    rememberLanguage(lang)
    const [, first, ...rest] = loc.pathname.split('/')
    if (isLang(first)) navigate(`/${[lang, ...rest].join('/')}${loc.search}${loc.hash}`)
    else void i18n.changeLanguage(lang)
  }
}

export function LanguageMenu({ className, compact }: { className?: string; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const switchTo = useSwitchLanguage()
  const current = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size={compact ? 'sm' : 'default'} className={cn('gap-1.5', className)} aria-label={`${t('common.language')}: ${current.name}`}>
          <Globe className="size-4" aria-hidden />
          <span lang={current.code}>{current.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={current.code} onValueChange={(v) => switchTo(v as Lang)}>
          {LANGUAGES.map((l) => (
            <DropdownMenuRadioItem key={l.code} value={l.code} lang={l.code} className="min-h-11">
              {l.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
