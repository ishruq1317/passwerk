import { Camera, Loader2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { checkFile, cropPhoto, PHOTO_ASPECT, randomName } from '@/lib/images'
import { supabase } from '@/lib/supabase'

/** Pick → crop in the browser to the card's photo ratio (with a guide overlay) → upload to the private bucket. */
export function PhotoUpload({ orgId, workerId, onUploaded, label }: { orgId: string; workerId: string; onUploaded: (path: string) => Promise<void>; label: string }) {
  const { t } = useTranslation()
  const [src, setSrc] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)
  const onComplete = useCallback((_: Area, px: Area) => setArea(px), [])

  const pick = (file: File | undefined) => {
    if (!file) return
    const err = checkFile(file, false)
    if (err) { toast.error(t(err)); return }
    setSrc(URL.createObjectURL(file))
  }
  const save = async () => {
    if (!src || !area) return
    setBusy(true)
    try {
      const blob = await cropPhoto(src, area)
      const path = `${orgId}/${workerId}/${randomName('jpg')}`
      const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw error
      await onUploaded(path)
      setSrc(null)
      toast.success(t('upload.photoSaved'))
    } catch { toast.error(t('upload.failed')) } finally { setBusy(false) }
  }

  return (
    <>
      <Button asChild variant="outline" className="h-11">
        <label className="cursor-pointer">
          <Camera className="size-4" aria-hidden />{label}
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="user" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </Button>
      <Dialog open={src !== null} onOpenChange={(o) => !o && setSrc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('upload.cropTitle')}</DialogTitle>
            <DialogDescription>{t('upload.cropHelp')}</DialogDescription>
          </DialogHeader>
          <div className="relative h-80 overflow-hidden rounded-md bg-ink">
            {src && (
              <Cropper image={src} crop={crop} zoom={zoom} aspect={PHOTO_ASPECT} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onComplete}
                showGrid={false} objectFit="contain" />
            )}
            {/* guide: where the face should sit inside the card photo */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
              <div className="aspect-[21.5/27.5] h-[80%]">
                <div className="mx-auto mt-[14%] h-[52%] w-[62%] rounded-[50%] border-2 border-dashed border-white/80" />
              </div>
            </div>
          </div>
          <label className="grid gap-1 text-sm">
            {t('upload.zoom')}
            <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="h-11 accent-primary" />
          </label>
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={() => setSrc(null)}>{t('common.cancel')}</Button>
            <Button className="h-11" onClick={save} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{t('upload.usePhoto')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
