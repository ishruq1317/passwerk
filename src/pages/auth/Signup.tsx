import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { PasswordInput, StrengthMeter } from '@/components/PasswordInput'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth'
import { Field, FieldError, TextField, useZodForm } from '@/lib/form'
import { errorKey, supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

export const passwordSchema = z.string().min(10, 'v.passwordMin').max(72, 'v.passwordMax')
const email = z.string().trim().min(1, 'v.emailRequired').pipe(z.email('v.email'))
const terms = z.literal(true, 'v.terms')

/** Creates the account; returns true when a session exists (email confirmation off). */
export async function signUp(addr: string, password: string, lng: string, meta: Record<string, string>, redirectPath: string) {
  const { data, error } = await supabase.auth.signUp({
    email: addr, password,
    options: { data: { locale: lng, ...meta }, emailRedirectTo: location.origin + redirectPath },
  })
  if (error) throw error
  // Supabase returns a user with no identities for an address that already exists; say nothing specific.
  if (data.user && data.user.identities?.length === 0) throw new Error('signup_failed')
  return Boolean(data.session)
}

const schema = z.object({ company: z.string().trim().min(2, 'v.companyMin').max(120, 'v.tooLong'), email, password: passwordSchema, terms })

export default function Signup() {
  const { t } = useTranslation()
  const { lng = 'en' } = useParams()
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const form = useZodForm(schema, { company: '', email: '', password: '', terms: false })
  const [error, setError] = useState('')

  const onSubmit = form.submit(async ({ company, email, password }) => {
    setError('')
    try {
      const hasSession = await signUp(email, password, lng, { company_name: company }, `/${lng}/welcome`)
      if (!hasSession) { navigate(`/${lng}/verify-email?email=${encodeURIComponent(email)}`); return }
      const { error } = await supabase.rpc('create_organisation', { p_name: company })
      if (error) throw error
      await refresh()
      navigate(`/${lng}/app/setup`, { replace: true })
    } catch (e) {
      const key = errorKey(e as Error)
      setError(key === 'errors.generic' ? 'auth.signupFailed' : key)
    }
  })

  return (
    <AuthLayout title={t('auth.signupTitle')} subtitle={t('auth.signupSubtitle')}>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <TextField form={form} name="company" label={t('auth.company')} autoComplete="organization" />
        <TextField form={form} name="email" label={t('auth.workEmail')} type="email" autoComplete="email" inputMode="email" />
        <Field id="password" label={t('auth.password')} hint={t('auth.passwordHint')} error={form.errors.password}>
          <PasswordInput {...form.bind('password')} autoComplete="new-password" />
          <StrengthMeter password={String(form.values.password)} />
        </Field>
        <TermsCheckbox form={form} />
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{t(error)}</p>}
        <Button type="submit" className="h-11" disabled={form.busy}>
          {form.busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {form.busy ? t('auth.creating') : t('auth.createCompany')}
        </Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {t('auth.haveAccount')} <Link className="text-link underline" to={`/${lng}/login`}>{t('auth.signIn')}</Link>
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{t('auth.workerHint')}</p>
    </AuthLayout>
  )
}

export function TermsCheckbox({ form }: { form: ReturnType<typeof useZodForm> }) {
  const { lng } = useParams()
  return (
    <div className="grid gap-1">
      <div className="flex items-start gap-3">
        <Checkbox id="terms" checked={form.values.terms === true} onCheckedChange={(v) => form.set('terms', v === true)}
          aria-invalid={form.errors.terms ? true : undefined} aria-describedby={form.errors.terms ? 'terms-error' : undefined} className="mt-0.5 size-5" />
        <Label htmlFor="terms" className="text-sm leading-snug font-normal">
          <span>
            <Trans i18nKey="auth.acceptTerms" components={{
              terms: <Link className="text-link underline" to={`/${lng}/terms`} target="_blank" />,
              privacy: <Link className="text-link underline" to={`/${lng}/privacy`} target="_blank" />,
            }} />
          </span>
        </Label>
      </div>
      <FieldError id="terms" error={form.errors.terms} />
    </div>
  )
}
