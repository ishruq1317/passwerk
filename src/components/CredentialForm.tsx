import { Loader2, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CredentialType } from '@/lib/data'
import { Field, useZodForm } from '@/lib/form'
import { addMonths, todayIso } from '@/lib/format'
import { checkFile, prepareCertificate, randomName } from '@/lib/images'
import { supabase } from '@/lib/supabase'

const schema = z.object({
  type: z.string().min(1, 'v.pickType'),
  issued: z.iso.date('v.date').refine((d) => d <= todayIso(), 'v.issuedFuture'),
  expires: z.union([z.literal(''), z.iso.date('v.date')]),
}).refine((v) => !v.expires || v.expires >= v.issued, { path: ['expires'], message: 'v.expiresBeforeIssued' })

/** Upload a certificate with issue and expiry dates. It goes to the review queue as pending. */
export function CredentialForm({ orgId, workerId, types, onSaved }: { orgId: string; workerId: string; types: CredentialType[]; onSaved: () => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const form = useZodForm(schema, { type: '', issued: '', expires: '' })
  const type = types.find((x) => x.id === form.values.type)

  const setIssued = (v: string) => {
    form.set('issued', v)
    if (type?.validity_months && v && !form.values.expires) form.set('expires', addMonths(v, type.validity_months))
  }
  const submit = form.submit(async (v) => {
    if (type?.evidence_required && !file) { setFileError('upload.fileRequired'); return }
    try {
      let file_path: string | null = null
      if (file) {
        const blob = await prepareCertificate(file)
        file_path = `${orgId}/${workerId}/${randomName(file.type === 'application/pdf' ? 'pdf' : 'jpg')}`
        const { error } = await supabase.storage.from('certificates').upload(file_path, blob, { contentType: file.type === 'application/pdf' ? 'application/pdf' : 'image/jpeg' })
        if (error) throw error
      }
      const { error } = await supabase.from('credentials').insert({
        organisation_id: orgId, worker_id: workerId, credential_type_id: v.type, issued_on: v.issued, expires_on: v.expires || null, file_path,
      })
      if (error) throw error
      toast.success(t('credentials.submitted'))
      setOpen(false); setFile(null); form.set('type', ''); form.set('issued', ''); form.set('expires', '')
      onSaved()
    } catch { toast.error(t('upload.failed')) }
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="h-11"><Upload className="size-4" aria-hidden />{t('credentials.add')}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('credentials.addTitle')}</DialogTitle>
          <DialogDescription>{t('credentials.addHelp')}</DialogDescription>
        </DialogHeader>
        <form id="cred-form" onSubmit={submit} noValidate className="grid gap-4">
          <Field id="type" label={t('credentials.type')} error={form.errors.type}>
            <Select value={String(form.values.type)} onValueChange={(v) => form.set('type', v)}>
              <SelectTrigger id="type" className="h-11 w-full" aria-invalid={form.errors.type ? true : undefined}><SelectValue placeholder={t('credentials.pickType')} /></SelectTrigger>
              <SelectContent>{types.map((x) => <SelectItem key={x.id} value={x.id} className="min-h-11">{x.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="issued" label={t('credentials.issued')} error={form.errors.issued}>
              <Input type="date" className="h-11" {...form.bind('issued')} onChange={(e) => setIssued(e.target.value)} max={todayIso()} />
            </Field>
            <Field id="expires" label={t('credentials.expires')} hint={t('credentials.expiresHint')} error={form.errors.expires}>
              <Input type="date" className="h-11" {...form.bind('expires')} />
            </Field>
          </div>
          <Field id="file" label={type?.evidence_required === false ? t('credentials.fileOptional') : t('credentials.file')} hint={t('credentials.fileHint')} error={fileError}>
            <Input id="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="h-11"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                const err = f ? checkFile(f, true) : null
                setFileError(err ?? ''); setFile(err ? null : f)
              }} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" className="h-11" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button type="submit" form="cred-form" className="h-11" disabled={form.busy}>{form.busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{t('credentials.submit')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
