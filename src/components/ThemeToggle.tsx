import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useTheme, type ThemeChoice } from '@/lib/theme'

export function ThemeToggle() {
  const { t } = useTranslation()
  const { choice, dark, setChoice } = useTheme()
  const Icon = dark ? Moon : Sun
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-10" aria-label={t('theme.label')}>
          <Icon className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={choice} onValueChange={(v) => setChoice(v as ThemeChoice)}>
          <DropdownMenuRadioItem value="light" className="min-h-11"><Sun className="size-4" aria-hidden />{t('theme.light')}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" className="min-h-11"><Moon className="size-4" aria-hidden />{t('theme.dark')}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system" className="min-h-11"><Monitor className="size-4" aria-hidden />{t('theme.system')}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
