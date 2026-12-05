import { Loader2, MailCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { PasswordInput, StrengthMeter } from '@/components/PasswordInput'
import { PageSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { Field, TextField, useZodForm } from '@/lib/form'
import { errorKey, smtpEnabled, supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'
import { passwordSchema, signUp, TermsCheckbox } from './Signup'

const emailSchema = z.object({ email: z.string().trim().min(1, 'v.emailRequired').pipe(z.email('v.email')) })

export function ForgotPassword() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const form = useZodForm(emailSchema, { email: '' })
  const [sent, setSent] = useState(false)
  const onSubmit = form.submit(async ({ email }) => {
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/${lng}/reset-password` })
    setSent(true) // never reveal whether the address is registered
  })
  return (
    <AuthLayout title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')}>
      {sent ? (
        <p role="status" className="rounded-md border p-4 text-sm">{t('auth.resetSent')}</p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <TextField form={form} name="email" label={t('auth.email')} type="email" autoComplete="username" />
          {!smtpEnabled && <p className="text-xs text-muted-foreground">{t('auth.noSmtpNote')}</p>}
          <Button type="submit" className="h-11" disabled={form.busy}>
            {form.busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{t('auth.sendReset')}
          </Button>
        </form>
      )}
      <p className="mt-4 text-sm"><Link className="text-link underline" to={`/${lng}/login`}>{t('auth.backToLogin')}</Link></p>
    </AuthLayout>
  )
}

export function ResetPassword() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { session, loading } = useAuth()
  const form = useZodForm(z.object({ password: passwordSchema }), { password: '' })
  const onSubmit = form.submit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { toast.error(t(errorKey(error))); return }
    toast.success(t('auth.passwordChanged'))
    navigate(`/${lng}/app`, { replace: true })
  })
  if (loading) return <PageSkeleton />
  return (
    <AuthLayout title={t('auth.resetTitle')}>
      {!session ? (
        <p className="text-sm">{t('auth.resetExpired')} <Link className="text-link underline" to={`/${lng}/forgot-password`}>{t('auth.sendReset')}</Link></p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field id="password" label={t('auth.newPassword')} hint={t('auth.passwordHint')} error={form.errors.password}>
            <PasswordInput {...form.bind('password')} autoComplete="new-password" />
            <StrengthMeter password={String(form.values.password)} />
          </Field>
          <Button type="submit" className="h-11" disabled={form.busy}>{t('auth.savePassword')}</Button>
        </form>
      )}
    </AuthLayout>
  )
}

export function VerifyEmail() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const [params] = useSearchParams()
  const email = params.get('email') ?? ''
  const resend = async () => {
    await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${location.origin}/${lng}/welcome` } })
    toast.success(t('auth.resent'))
  }
  return (
    <AuthLayout title={t('auth.verifyTitle')}>
      <div className="flex gap-3 rounded-md border p-4">
        <MailCheck className="size-5 shrink-0 text-primary" aria-hidden />
        <p className="text-sm">{t('auth.verifyText', { email })}</p>
      </div>
      {email && <Button variant="outline" className="mt-4 h-11 w-full" onClick={resend}>{t('auth.resend')}</Button>}
      <p className="mt-4 text-sm"><Link className="text-link underline" to={`/${lng}/login`}>{t('auth.backToLogin')}</Link></p>
    </AuthLayout>
  )
}

/** Signed in but in no company yet: create one, or join with a code. */
export function Welcome() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { session, role, loading, refresh } = useAuth()
  const meta = (session?.user.user_metadata ?? {}) as Record<string, string>
  const form = useZodForm(z.object({ company: z.string().trim().min(2, 'v.companyMin').max(120, 'v.tooLong') }), { company: meta.company_name ?? '' })
  const code = useZodForm(z.object({ code: z.string().trim().regex(/^[0-9A-Za-z]{8}$/, 'v.joinCode') }), { code: '' })
  if (loading) return <PageSkeleton />
  if (!session) return <Navigate to={`/${lng}/login`} replace />
  if (role) return <Navigate to={`/${lng}/app`} replace />
  const create = form.submit(async ({ company }) => {
    const { error } = await supabase.rpc('create_organisation', { p_name: company })
    if (error) { toast.error(t(errorKey(error))); return }
    await refresh()
    navigate(`/${lng}/app/setup`, { replace: true })
  })
  return (
    <AuthLayout title={t('welcome.title')} subtitle={t('welcome.subtitle')}>
      <form onSubmit={create} noValidate className="grid gap-4">
        <TextField form={form} name="company" label={t('auth.company')} autoComplete="organization" />
        <Button type="submit" className="h-11" disabled={form.busy}>{t('auth.createCompany')}</Button>
      </form>
      <form onSubmit={code.submit(async ({ code: c }) => navigate(`/${lng}/join/${c.toUpperCase()}`))} noValidate className="mt-8 grid gap-4 border-t pt-6">
        <TextField form={code} name="code" label={t('welcome.haveCode')} autoComplete="off" className="font-mono" />
        <Button type="submit" variant="outline" className="h-11">{t('welcome.useCode')}</Button>
      </form>
    </AuthLayout>
  )
}

const joinSchema = z.object({
  fullName: z.string().trim().min(2, 'v.nameMin').max(120, 'v.tooLong'),
  email: z.string().trim().min(1, 'v.emailRequired').pipe(z.email('v.email')),
  password: passwordSchema,
  terms: z.literal(true, 'v.terms'),
})

/** Worker onboarding through a join code (/join/<code>) or a personal invite (/invite/<token>). */
export function Join({ kind }: { kind: 'code' | 'invite' }) {
  const { t } = useTranslation()
  const { lng = 'en', code: param = '' } = useParams()
  const navigate = useNavigate()
  const { session, role, loading, refresh } = useAuth()
  const [target, setTarget] = useState<{ org: string; role?: string; email?: string } | null | undefined>(undefined)
  const signedIn = Boolean(session)
  const schema = (signedIn ? joinSchema.pick({ fullName: true }) : joinSchema) as typeof joinSchema
  const form = useZodForm(schema, { fullName: '', email: '', password: '', terms: false })

  useEffect(() => {
    if (kind === 'code') {
      supabase.rpc('lookup_join_code', { p_code: param }).then(({ data }) => setTarget(data ? { org: data as string } : null))
    } else {
      supabase.rpc('lookup_invite', { p_token: param }).then(({ data }) => {
        const row = (data as { organisation: string; role: string; email: string | null }[] | null)?.[0]
        setTarget(row ? { org: row.organisation, role: row.role, email: row.email ?? undefined } : null)
        if (row?.email) form.set('email', row.email)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, param])

  const onSubmit = form.submit(async (data) => {
    const d = data as z.infer<typeof joinSchema>
    try {
      if (!signedIn) {
        const hasSession = await signUp(d.email, d.password, lng, { full_name: d.fullName }, `/${lng}/${kind === 'code' ? 'join' : 'invite'}/${param}`)
        if (!hasSession) { navigate(`/${lng}/verify-email?email=${encodeURIComponent(d.email)}`); return }
      }
      const { error } = kind === 'code'
        ? await supabase.rpc('join_with_code', { p_code: param, p_full_name: d.fullName, p_locale: lng })
        : await supabase.rpc('accept_invite', { p_token: param, p_full_name: d.fullName, p_locale: lng })
      if (error) throw error
      await refresh()
      navigate(`/${lng}/app`, { replace: true })
    } catch (e) {
      const key = errorKey(e as Error)
      toast.error(t(key === 'errors.generic' ? 'auth.signupFailed' : key))
    }
  })

  if (loading || target === undefined) return <PageSkeleton />
  if (role) return <Navigate to={`/${lng}/app`} replace />
  return (
    <AuthLayout
      title={target ? t('join.title', { org: target.org }) : t('join.invalidTitle')}
      subtitle={target ? t(target.role && target.role !== 'worker' ? 'join.subtitleStaff' : 'join.subtitle', { role: t(`roles.${target.role ?? 'worker'}`) }) : t(kind === 'code' ? 'join.invalidCode' : 'join.invalidInvite')}
    >
      {target && (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <TextField form={form} name="fullName" label={t('join.fullName')} autoComplete="name" hint={t('join.fullNameHint')} />
          {!signedIn && (
            <>
              <TextField form={form} name="email" label={t('auth.email')} type="email" autoComplete="email" readOnly={Boolean(target.email)} />
              <Field id="password" label={t('auth.password')} hint={t('auth.passwordHint')} error={form.errors.password}>
                <PasswordInput {...form.bind('password')} autoComplete="new-password" />
                <StrengthMeter password={String(form.values.password)} />
              </Field>
              <TermsCheckbox form={form} />
            </>
          )}
          <Button type="submit" className="h-11" disabled={form.busy}>
            {form.busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{t('join.submit')}
          </Button>
          {!signedIn && <p className="text-sm text-muted-foreground">{t('auth.haveAccount')} <Link className="text-link underline" to={`/${lng}/login?next=${encodeURIComponent(location.pathname)}`}>{t('auth.signIn')}</Link></p>}
        </form>
      )}
    </AuthLayout>
  )
}
