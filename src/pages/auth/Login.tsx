import { HardHat, Loader2, ScanLine, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { PasswordInput } from '@/components/PasswordInput'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { enterDemo, useAuth } from '@/lib/auth'
import { Field, TextField, useZodForm } from '@/lib/form'
import { errorKey, googleEnabled, smtpEnabled, supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

/** Only same-site paths are allowed as ?next= targets. */
export const safeNext = (next: string | null, fallback: string) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : fallback

const schema = z.object({
  email: z.string().trim().min(1, 'v.emailRequired').pipe(z.email('v.email')),
  password: z.string().min(1, 'v.passwordRequired'),
})

export default function Login() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const next = safeNext(params.get('next'), `/${lng}/app`)
  const form = useZodForm(schema, { email: '', password: '' })
  const [error, setError] = useState('')
  const [demoBusy, setDemoBusy] = useState<string | null>(null)
  const [magicSent, setMagicSent] = useState(false)

  const onSubmit = form.submit(async ({ email, password }) => {
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setError(error.message.match(/rate/i) ? 'errors.rate_limit' : 'auth.badCredentials'); return }
    await refresh()
    navigate(next, { replace: true })
  })

  const magic = async () => {
    const r = schema.shape.email.safeParse(form.values.email)
    if (!r.success) { form.setErrors({ email: r.error.issues[0].message }); document.getElementById('email')?.focus(); return }
    await supabase.auth.signInWithOtp({ email: r.data, options: { shouldCreateUser: false, emailRedirectTo: location.origin + next } })
    setMagicSent(true) // same message whether or not the address is registered
  }

  const demo = async (role: 'admin' | 'checker' | 'worker') => {
    setDemoBusy(role)
    try {
      await enterDemo(role)
      await refresh()
      navigate(`/${lng}/app`, { replace: true })
    } catch (e) {
      toast.error(t(errorKey(e as Error)))
    } finally { setDemoBusy(null) }
  }

  return (
    <AuthLayout title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <TextField form={form} name="email" label={t('auth.email')} type="email" autoComplete="username" inputMode="email" />
        <Field id="password" label={t('auth.password')} error={form.errors.password}>
          <PasswordInput {...form.bind('password')} autoComplete="current-password" />
        </Field>
        <div className="-mt-2 text-right text-sm">
          <Link className="text-link underline" to={`/${lng}/forgot-password`}>{t('auth.forgot')}</Link>
        </div>
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{t(error)}</p>}
        <Button type="submit" className="h-11" disabled={form.busy}>
          {form.busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {form.busy ? t('auth.signingIn') : t('auth.signIn')}
        </Button>
        {smtpEnabled && (
          magicSent
            ? <p role="status" className="text-sm text-muted-foreground">{t('auth.magicSent')}</p>
            : <Button type="button" variant="outline" className="h-11" onClick={magic}>{t('auth.magicLink')}</Button>
        )}
        {googleEnabled && (
          <Button type="button" variant="outline" className="h-11"
            onClick={() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + next } })}>
            {t('auth.google')}
          </Button>
        )}
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {t('auth.noAccount')} <Link className="text-link underline" to={`/${lng}/signup`}>{t('auth.createCompany')}</Link>
      </p>

      <Separator className="my-6" />
      <section aria-labelledby="demo-h">
        <h2 id="demo-h" className="font-medium">{t('demo.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('demo.text')}</p>
        <div className="mt-3 grid gap-2">
          {([['admin', ShieldCheck], ['checker', ScanLine], ['worker', HardHat]] as const).map(([role, Icon]) => (
            <Button key={role} variant="secondary" className="h-11 justify-start" disabled={demoBusy !== null} onClick={() => demo(role)} data-testid={`demo-${role}`}>
              {demoBusy === role ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Icon className="size-4" aria-hidden />}
              {t(`demo.as.${role}`)}
            </Button>
          ))}
        </div>
      </section>
    </AuthLayout>
  )
}
