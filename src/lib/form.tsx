import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Values = Record<string, string | boolean>

/** Zod-backed form state: validate on blur, all fields on submit, errors are i18n keys. */
export function useZodForm<S extends z.ZodType<unknown, Values>>(schema: S, initial: { [K in keyof z.input<S>]: string | boolean }) {
  const [values, setValues] = useState<Values>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const issuesFor = (v: Values) => {
    const r = schema.safeParse(v)
    const out: Record<string, string> = {}
    if (!r.success) for (const i of r.error.issues) out[String(i.path[0])] ??= i.message
    return out
  }
  const validate = (name: string, v = values) => setErrors((e) => ({ ...e, [name]: issuesFor(v)[name] ?? '' }))
  const set = (name: string, value: string | boolean) => {
    const next = { ...values, [name]: value }
    setValues(next)
    if (errors[name]) validate(name, next) // clear the error as soon as it is fixed
  }
  const bind = (name: string) => ({
    id: name,
    name,
    value: String(values[name] ?? ''),
    onChange: (e: { target: { value: string } }) => set(name, e.target.value),
    onBlur: () => validate(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  })
  const submit = (fn: (data: z.output<S>) => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault()
    const all = issuesFor(values)
    setErrors(all)
    const first = Object.keys(all)[0]
    if (first) { document.getElementById(first)?.focus(); return }
    setBusy(true)
    try { await fn(schema.parse(values)) } finally { setBusy(false) }
  }
  return { values, set, errors, setErrors, bind, submit, busy }
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  const { t } = useTranslation()
  if (!error) return null
  return <p id={`${id}-error`} className="text-sm text-destructive" role="alert">{t(error)}</p>
}

export function Field({ label, hint, error, children, id, className }: {
  label: string; hint?: string; error?: string; children: ReactNode; id: string; className?: string
}) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError id={id} error={error} />
    </div>
  )
}

export function TextField({ form, name, label, hint, className, ...rest }: {
  form: ReturnType<typeof useZodForm>; name: string; label: string; hint?: string; className?: string
} & Omit<React.ComponentProps<typeof Input>, 'form' | 'name'>) {
  return (
    <Field id={name} label={label} hint={hint} error={form.errors[name]} className={className}>
      <Input {...form.bind(name)} {...rest} className="h-11" />
    </Field>
  )
}
