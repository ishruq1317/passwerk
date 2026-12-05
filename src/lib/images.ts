// Uploads are checked for type and size, re-drawn on a canvas (which drops EXIF data such as
// GPS position) and resized in the browser before they reach the private buckets.

export const PHOTO_W = 600
export const PHOTO_H = Math.round((600 * 27.5) / 21.5) // the card's photo window ratio
export const PHOTO_ASPECT = 21.5 / 27.5

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024
export const MAX_PDF_BYTES = 10 * 1024 * 1024

export function checkFile(file: File, allowPdf: boolean): string | null {
  if (file.type === 'application/pdf') return allowPdf ? (file.size > MAX_PDF_BYTES ? 'upload.tooBig' : null) : 'upload.badType'
  if (!IMAGE_TYPES.includes(file.type)) return 'upload.badType'
  return file.size > MAX_IMAGE_BYTES ? 'upload.tooBig' : null
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

const toBlob = (canvas: HTMLCanvasElement, quality = 0.88) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', quality))

/** Crops the chosen area to the card photo size. */
export async function cropPhoto(src: string, area: { x: number; y: number; width: number; height: number }) {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_W
  canvas.height = PHOTO_H
  canvas.getContext('2d')!.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, PHOTO_W, PHOTO_H)
  return toBlob(canvas)
}

/** Certificates: images are resized (longest side 2000 px) and re-encoded; PDFs pass through. */
export async function prepareCertificate(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') return file
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await toBlob(canvas, 0.85)
  } finally { URL.revokeObjectURL(url) }
}

export const randomName = (ext: string) => `${crypto.randomUUID()}.${ext}`
