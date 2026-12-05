import QRCode from 'qrcode'
import { useMemo, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { safeAccent, textOn } from '@/lib/contrast'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

// ISO/IEC 7810 ID-1: 85.60 × 53.98 mm, corner radius ≈ 3 mm. All drawing units below are mm.
export const CARD_W = 85.6
export const CARD_H = 53.98
export const BLEED = 3
const R = 3.18

export type WorkerType = 'employee' | 'contractor' | 'visitor'
// Worker-type bands. Never status colours: a printed card cannot update.
export const TYPE_COLOURS: Record<WorkerType, string> = { employee: '#1E3A8A', contractor: '#6D28D9', visitor: '#0F5F59' }

export interface CardData {
  fullName: string
  trade: string | null
  employer: string | null
  workerType: WorkerType
  idNumber: string | null
  validUntil: string | null
  photoUrl: string | null
  org: { name: string; accent: string; logoUrl: string | null; lostCardContact: string | null }
  /** …/v/<token>; null until a card is issued (or for viewers who may not see the token). */
  verifyUrl: string | null
}

interface SideProps {
  data: CardData
  bleed?: boolean
  /** Inline @font-face CSS for rasterising (an SVG drawn as an image cannot see page fonts). */
  fontCss?: string
  className?: string
  title?: string
}

const SANS = "'Space Grotesk', ui-sans-serif, system-ui, sans-serif"
const MONO = "'Space Mono', ui-monospace, monospace"

function frame(bleed?: boolean) {
  const b = bleed ? BLEED : 0
  return { viewBox: `${-b} ${-b} ${CARD_W + 2 * b} ${CARD_H + 2 * b}`, b, rx: bleed ? 0 : R }
}

const fit = (text: string, maxMm: number, base: number, min: number, em = 0.58) =>
  Math.max(min, Math.min(base, maxMm / Math.max(1, text.length * em)))

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

function Defs({ id, fontCss, b }: { id: string; fontCss?: string; b: number }) {
  return (
    <defs>
      {fontCss && <style>{fontCss}</style>}
      <clipPath id={`${id}-card`}>
        <rect x={-b} y={-b} width={CARD_W + 2 * b} height={CARD_H + 2 * b} rx={b ? 0 : R} />
      </clipPath>
      <clipPath id={`${id}-photo`}>
        <rect x="5" y="13.5" width="21.5" height="27.5" rx="1.6" />
      </clipPath>
    </defs>
  )
}

export function CardFront({ data, bleed, fontCss, className, title }: SideProps) {
  const { t } = useTranslation()
  const { viewBox, b, rx } = frame(bleed)
  const id = useMemo(() => 'c' + Math.random().toString(36).slice(2, 8), [])
  const accent = safeAccent(data.org.accent)
  const band = TYPE_COLOURS[data.workerType]
  const bandText = textOn(band)
  const name = clip(data.fullName, 32)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} className={className} role="img" aria-label={title ?? t('card.frontLabel', { name: data.fullName })}>
      <Defs id={id} fontCss={fontCss} b={b} />
      <g clipPath={`url(#${id}-card)`}>
        <rect x={-b} y={-b} width={CARD_W + 2 * b} height={CARD_H + 2 * b} fill="#FFFFFF" />
        {/* header */}
        <rect x={-b} y={-b} width={CARD_W + 2 * b} height={10.5 + b} fill="#F6F7F9" />
        <rect x={-b} y={10.5} width={CARD_W + 2 * b} height="0.6" fill={accent} />
        {data.org.logoUrl ? (
          <image href={data.org.logoUrl} x="5" y="2.2" width="30" height="6.2" preserveAspectRatio="xMinYMid meet" />
        ) : (
          <text x="5" y="7.2" fontFamily={SANS} fontWeight="700" fontSize={fit(data.org.name, 52, 3.6, 2.4)} fill={accent}>{clip(data.org.name, 40)}</text>
        )}
        <text x={CARD_W - 5} y="6.9" textAnchor="end" fontFamily={SANS} fontSize="2.1" fill="#5B6472" letterSpacing="0.15">{t('card.idCard').toUpperCase()}</text>
        {/* photo */}
        <rect x="5" y="13.5" width="21.5" height="27.5" rx="1.6" fill="#EDEFF3" />
        {data.photoUrl ? (
          <image href={data.photoUrl} x="5" y="13.5" width="21.5" height="27.5" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}-photo)`} />
        ) : (
          <g fill="#C3C9D2">
            <circle cx="15.75" cy="23.5" r="5" />
            <path d="M6.5 41 a9.25 8 0 0 1 18.5 0 z" />
          </g>
        )}
        <rect x="5" y="13.5" width="21.5" height="27.5" rx="1.6" fill="none" stroke="#E2E5EA" strokeWidth="0.25" />
        {/* details */}
        <text x="30.5" y="18.6" fontFamily={SANS} fontWeight="700" fontSize={fit(name, 50, 4.4, 2.8)} fill="#0E1116">{name}</text>
        <text x="30.5" y="23.4" fontFamily={SANS} fontWeight="500" fontSize="3" fill="#0E1116">{clip(data.trade ?? '—', 30)}</text>
        <text x="30.5" y="27.4" fontFamily={SANS} fontSize="2.5" fill="#5B6472">{clip(data.employer ?? '', 38)}</text>
        <text x="30.5" y="33" fontFamily={SANS} fontSize="1.9" fill="#5B6472" letterSpacing="0.12">{t('card.idNumber').toUpperCase()}</text>
        <text x="30.5" y="36.6" fontFamily={MONO} fontWeight="700" fontSize="3.1" fill="#0E1116">{data.idNumber ?? 'PW-····-····'}</text>
        <text x="30.5" y="40.3" fontFamily={SANS} fontSize="1.9" fill="#5B6472" letterSpacing="0.12">{t('card.validUntil').toUpperCase()}</text>
        <text x="30.5" y="43.3" fontFamily={MONO} fontSize="2.6" fill="#0E1116">{data.validUntil ? formatDate(data.validUntil) : '—'}</text>
        {/* worker-type band */}
        <rect x={-b} y="47.2" width={CARD_W + 2 * b} height={CARD_H - 47.2 + b} fill={band} />
        <text x="5" y="51.6" fontFamily={SANS} fontWeight="700" fontSize="2.7" fill={bandText} letterSpacing="0.4">{t(`workerType.${data.workerType}`).toUpperCase()}</text>
      </g>
      {!bleed && <rect x="0.12" y="0.12" width={CARD_W - 0.24} height={CARD_H - 0.24} rx={rx} fill="none" stroke="#E2E5EA" strokeWidth="0.24" />}
    </svg>
  )
}

/** QR modules as one SVG path, with a 4-module quiet zone inside `size` mm. */
export function qrPath(url: string) {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
  return { d, modules: n + 8 }
}

export const QR_MM = 26 // ≥ 22 mm including the quiet zone

export function CardBack({ data, bleed, fontCss, className, title }: SideProps) {
  const { t } = useTranslation()
  const { viewBox, b, rx } = frame(bleed)
  const id = useMemo(() => 'c' + Math.random().toString(36).slice(2, 8), [])
  const qr = useMemo(() => (data.verifyUrl ? qrPath(data.verifyUrl) : null), [data.verifyUrl])
  const short = data.verifyUrl?.replace(/^https?:\/\//, '') ?? ''
  const [host, token] = short.split('/v/')
  const accent = safeAccent(data.org.accent)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} className={className} role="img" aria-label={title ?? t('card.backLabel')}>
      <Defs id={id} fontCss={fontCss} b={b} />
      <g clipPath={`url(#${id}-card)`}>
        <rect x={-b} y={-b} width={CARD_W + 2 * b} height={CARD_H + 2 * b} fill="#FFFFFF" />
        <rect x={-b} y={-b} width={CARD_W + 2 * b} height={2.2 + b} fill={accent} />
        <g transform="translate(4 9.5)">
          <rect width={QR_MM} height={QR_MM} fill="#FFFFFF" />
          {qr ? (
            <path d={qr.d} transform={`scale(${QR_MM / qr.modules})`} fill="#000000" shapeRendering="crispEdges" data-qr={data.verifyUrl ?? ''} />
          ) : (
            <g>
              <rect x="4" y="4" width={QR_MM - 8} height={QR_MM - 8} fill="none" stroke="#C3C9D2" strokeWidth="0.4" strokeDasharray="1 1" />
              <text x={QR_MM / 2} y={QR_MM / 2 + 1} textAnchor="middle" fontFamily={SANS} fontSize="2" fill="#5B6472">{t('card.qrPending')}</text>
            </g>
          )}
        </g>
        <text x="33" y="13.6" fontFamily={SANS} fontWeight="700" fontSize="3.6" fill="#0E1116">{t('card.scanForStatus')}</text>
        <text x="33" y="18.2" fontFamily={SANS} fontSize="2.2" fill="#5B6472">{t('card.orVisit')}</text>
        <text x="33" y="21.4" fontFamily={MONO} fontSize="2.15" fill="#0E1116">{host ? `${host}/v/` : ''}</text>
        <text x="33" y="24.4" fontFamily={MONO} fontSize="2.15" fill="#0E1116">{token ?? ''}</text>
        <text x="33" y="30" fontFamily={SANS} fontSize="1.9" fill="#5B6472" letterSpacing="0.12">{t('card.issuedBy').toUpperCase()}</text>
        <text x="33" y="33.2" fontFamily={SANS} fontWeight="500" fontSize="2.6" fill="#0E1116">{clip(data.org.name, 34)}</text>
        <text x="33" y="38.4" fontFamily={SANS} fontSize="1.9" fill="#5B6472" letterSpacing="0.12">{t('card.ifFound').toUpperCase()}</text>
        <text x="33" y="41.6" fontFamily={SANS} fontSize="2.4" fill="#0E1116">{clip(data.org.lostCardContact || data.org.name, 38)}</text>
        <g transform="translate(4 46.5) scale(0.16)" fill="none" stroke="#5B6472" strokeWidth="2.6">
          <rect x="2.5" y="6.5" width="27" height="19" rx="3.5" />
        </g>
        <text x="10.2" y="50.3" fontFamily={SANS} fontWeight="700" fontSize="2.2" fill="#5B6472">Passwerk</text>
        <text x={CARD_W - 4} y="50.3" textAnchor="end" fontFamily={MONO} fontSize="2" fill="#5B6472">{data.idNumber ?? ''}</text>
      </g>
      {!bleed && <rect x="0.12" y="0.12" width={CARD_W - 0.24} height={CARD_H - 0.24} rx={rx} fill="none" stroke="#E2E5EA" strokeWidth="0.24" />}
    </svg>
  )
}

/** Tap to flip. A 3D turn, or a cross-fade when the visitor prefers reduced motion. */
export function FlipCard({ data, className, tilt }: { data: CardData; className?: string; tilt?: boolean }) {
  const { t } = useTranslation()
  const [back, setBack] = useState(false)
  const toggle = () => setBack((v) => !v)
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() } }
  return (
    <div className={cn('group [perspective:1200px]', className)}>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={back}
        aria-label={back ? t('card.showFront') : t('card.showBack')}
        onClick={toggle}
        onKeyDown={onKey}
        className={cn(
          'relative aspect-[85.6/53.98] w-full cursor-pointer rounded-[3.7%/5.9%] outline-offset-4 transition-transform duration-[600ms] ease-out [transform-style:preserve-3d] motion-reduce:transition-none',
          back && 'motion-safe:[transform:rotateY(180deg)]',
          tilt && !back && 'motion-safe:[transform:rotate(-4deg)]',
        )}
      >
        <div className={cn('absolute inset-0 [backface-visibility:hidden] motion-reduce:transition-opacity motion-reduce:duration-200', back && 'motion-reduce:opacity-0')}>
          <CardFront data={data} className="size-full drop-shadow-sm" />
        </div>
        <div className={cn('absolute inset-0 [backface-visibility:hidden] motion-safe:[transform:rotateY(180deg)] motion-reduce:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-200', back && 'motion-reduce:opacity-100')}>
          <CardBack data={data} className="size-full drop-shadow-sm" />
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">{t('card.tapToFlip')}</p>
    </div>
  )
}

/** The sample on the landing and login pages: the fictional showcase card, whose QR opens a real verification page. */
export const SHOWCASE_TOKEN = 's7ozav1SNFDk-voyLwixAA'
export const SAMPLE_CARD: CardData = {
  fullName: 'Alex Example',
  trade: 'Site engineer',
  employer: 'Passwerk Showcase (demo)',
  workerType: 'employee',
  idNumber: 'PW-7K4M-2Q9Z',
  validUntil: '2030-12-31',
  photoUrl: '/demo/portraits/p5.svg',
  org: { name: 'Passwerk Showcase (demo)', accent: '#2F5BFF', logoUrl: null, lostCardContact: 'hello@passwerk.example' },
  verifyUrl: `${typeof location === 'undefined' ? '' : location.origin}/v/${SHOWCASE_TOKEN}`,
}
