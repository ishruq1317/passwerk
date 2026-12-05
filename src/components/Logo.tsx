import { cn } from '@/lib/utils'

/** The mark: a rounded card outline with a 2×2 grid of dots in one corner, hinting at a QR code. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6 shrink-0', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect x="2.5" y="6.5" width="27" height="19" rx="3.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <rect x="19" y="15" width="3" height="3" rx="0.8" fill="currentColor" />
      <rect x="23.5" y="15" width="3" height="3" rx="0.8" fill="currentColor" />
      <rect x="19" y="19.5" width="3" height="3" rx="0.8" fill="currentColor" />
      <rect x="23.5" y="19.5" width="3" height="3" rx="0.8" fill="#2F5BFF" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-bold tracking-tight', className)}>
      <LogoMark />
      <span className="text-lg leading-none">Passwerk</span>
    </span>
  )
}
