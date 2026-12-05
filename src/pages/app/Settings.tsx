import { Download, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { useSwitchLanguage } from '@/components/LanguageMenu'
import { PageHeader } from '@/components/EmptyState'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import { consent } from '@/lib/consent'
import { LANGUAGES, type Lang } from '@/lib/i18n'
import { errorKey, supabase } from '@/lib/supabase'
import { useTheme, type ThemeChoice } from '@/lib/theme'

/** Personal settings and data rights: language, theme, cookies, export and delete. */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { session, role, org } = useAuth()
  const { choice, setChoice } = useTheme()
  const switchTo = useSwitchLanguage()
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const word = t('settings.deleteWord')

  const exportData = async () => {
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) { toast.error(t(errorKey(error))); return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = `passwerk-my-data-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const deleteAccount = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      setBusy(false)
      toast.error(t(error.message.includes('last_admin') ? 'settings.lastAdmin' : errorKey(error)))
      return
    }
    await supabase.auth.signOut()
    toast.success(t('settings.deleted'))
    navigate(`/${lng}`, { replace: true })
  }

  const section = 'grid gap-3 rounded-md border bg-card p-5'
  return (
    <div className="max-w-2xl">
      <PageHeader title={t('settings.title')} description={t('settings.subtitle')} />
      <div className="grid gap-4">
        <section className={section} aria-labelledby="s-account">
          <h2 id="s-account" className="font-semibold">{t('settings.account')}</h2>
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t('settings.email')}</dt><dd className="break-all">{session?.user.email ?? t('settings.anonymous')}</dd>
            <dt className="text-muted-foreground">{t('settings.company')}</dt><dd>{org?.name ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('settings.role')}</dt><dd>{role ? t(`roles.${role}`) : '—'}</dd>
          </dl>
        </section>

        <section className={section} aria-labelledby="s-display">
          <h2 id="s-display" className="font-semibold">{t('settings.display')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="set-lang">{t('common.language')}</Label>
              <Select value={i18n.language} onValueChange={(v) => switchTo(v as Lang)}>
                <SelectTrigger id="set-lang" className="h-11 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{LANGUAGES.map((l) => <SelectItem key={l.code} value={l.code} lang={l.code} className="min-h-11">{l.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="set-theme">{t('theme.label')}</Label>
              <Select value={choice} onValueChange={(v) => setChoice(v as ThemeChoice)}>
                <SelectTrigger id="set-theme" className="h-11 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{(['light', 'dark', 'system'] as const).map((c) => <SelectItem key={c} value={c} className="min-h-11">{t(`theme.${c}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          {!consent.accepted('preferences') && <p className="text-xs text-muted-foreground">{t('settings.notRemembered')}</p>}
        </section>

        <section className={section} aria-labelledby="s-privacy">
          <h2 id="s-privacy" className="font-semibold">{t('settings.privacy')}</h2>
          <p className="text-sm text-muted-foreground">{t('settings.privacyText')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11" onClick={() => consent.showPreferences()}>{t('footer.cookieSettings')}</Button>
            <Button variant="outline" className="h-11" onClick={() => void exportData()}><Download className="size-4" aria-hidden />{t('settings.export')}</Button>
          </div>
        </section>

        <section className="grid gap-3 rounded-md border border-destructive/40 bg-card p-5" aria-labelledby="s-delete">
          <h2 id="s-delete" className="font-semibold">{t('settings.deleteTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t(role === 'admin' ? 'settings.deleteTextAdmin' : 'settings.deleteText')}</p>
          <AlertDialog onOpenChange={() => setConfirmText('')}>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="h-11 w-fit border-destructive/50 text-destructive"><Trash2 className="size-4" aria-hidden />{t('settings.delete')}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('settings.deleteConfirmTitle')}</AlertDialogTitle>
                <AlertDialogDescription>{t('settings.deleteConfirmText', { word })}</AlertDialogDescription>
              </AlertDialogHeader>
              <div className="grid gap-1.5">
                <Label htmlFor="del-word">{t('settings.typeWord', { word })}</Label>
                <Input id="del-word" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="h-11" autoComplete="off" />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11">{t('common.cancel')}</AlertDialogCancel>
                <AlertDialogAction className="h-11 bg-destructive text-white hover:bg-destructive/90" disabled={busy || confirmText.trim().toLowerCase() !== word.toLowerCase()}
                  onClick={(e) => { e.preventDefault(); void deleteAccount() }}>
                  {t('settings.deleteForever')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </div>
    </div>
  )
}
