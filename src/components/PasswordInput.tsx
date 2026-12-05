import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'

/** Show/hide toggle and a Caps Lock hint. */
export function PasswordInput(props: ComponentProps<typeof Input>) {
  const { t } = useTranslation()
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)
  return (
    <div>
      <div className="relative">
        <Input {...props} type={show ? 'text' : 'password'} className="h-11 pr-12" onKeyUp={onKey} onKeyDown={onKey} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-2"
        >
          {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
      {caps && <p className="mt-1 text-xs text-expiring-fg" role="status">{t('auth.capsLock')}</p>}
    </div>
  )
}

/** A rough strength score: length and character variety. Shown as a meter with a word. */
export function passwordScore(p: string) {
  let s = 0
  if (p.length >= 10) s++
  if (p.length >= 14) s++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p)) s++
  return Math.min(4, s)
}

export function StrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation()
  if (!password) return null
  const score = passwordScore(password)
  const label = t(`auth.strength.${score}`)
  const colour = score <= 1 ? 'bg-blocked' : score === 2 ? 'bg-expiring' : 'bg-clear'
  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < score ? colour : 'bg-muted'}`} />)}
      </div>
      <span className="text-xs text-muted-foreground">{t('auth.strengthLabel')}: {label}</span>
    </div>
  )
}
