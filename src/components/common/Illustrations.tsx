/**
 * Minh họa vector (offline) cho vườn cam, trạm bẫy dính và logo.
 * Không phụ thuộc ảnh bên ngoài để demo chạy được khi không có Internet.
 */
import { useId } from 'react'
import { cn } from '@/utils/cn'
import { mulberry32 } from '@/utils/random'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1D633D" />
      <path d="M16 6c-5 3-8 7-8 11.5C8 22 11.6 26 16 26s8-4 8-8.5C24 13 21 9 16 6z" fill="#87B85A" />
      <path d="M16 9v16" stroke="#1D633D" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3.2" fill="#F4C542" stroke="#1D633D" strokeWidth="1.4" />
    </svg>
  )
}

export function Logo({ className, light, compact }: { className?: string; light?: boolean; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark className="size-9 shrink-0" />
      {!compact && (
        <div className="leading-tight">
          <p className={cn('text-[15px] font-bold tracking-tight', light ? 'text-white' : 'text-foreground')}>
            AgriGuard <span className={light ? 'text-secondary' : 'text-primary'}>AI</span>
          </p>
          <p className={cn('text-[11px]', light ? 'text-white/65' : 'text-muted-foreground')}>Giám sát dịch hại thông minh</p>
        </div>
      )}
    </div>
  )
}

function Tree({ x, y, s, rand }: { x: number; y: number; s: number; rand: () => number }) {
  const fruits = Array.from({ length: 7 }).map(() => ({
    dx: (rand() - 0.5) * 30 * s,
    dy: (rand() - 0.6) * 22 * s,
    r: (2 + rand() * 1.2) * s,
  }))
  return (
    <g>
      <ellipse cx={x} cy={y + 2 * s} rx={20 * s} ry={4 * s} fill="#123d26" opacity="0.25" />
      <rect x={x - 1.6 * s} y={y - 8 * s} width={3.2 * s} height={10 * s} fill="#5a3d22" rx={1} />
      <circle cx={x - 8 * s} cy={y - 14 * s} r={11 * s} fill="#2f7a45" />
      <circle cx={x + 8 * s} cy={y - 14 * s} r={11 * s} fill="#2a6f3f" />
      <circle cx={x} cy={y - 22 * s} r={13 * s} fill="#368a4e" />
      <circle cx={x - 4 * s} cy={y - 26 * s} r={6 * s} fill="#4c9e5d" opacity="0.7" />
      {fruits.map((f, i) => (
        <circle key={i} cx={x + f.dx} cy={y - 16 * s + f.dy} r={f.r} fill={i % 3 === 0 ? '#f2a02b' : '#f08a1c'} />
      ))}
    </g>
  )
}

export function StationGlyph({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-1.6" y="-78" width="3.2" height="80" fill="#4b5563" rx="1" />
      {/* tấm pin mặt trời */}
      <g transform="translate(0 -84) rotate(-18)">
        <rect x="-15" y="-5" width="30" height="9" rx="1.5" fill="#1e3a5f" stroke="#cbd5e1" strokeWidth="0.8" />
        <path d="M-5 -5v9M5 -5v9M-15 -0.5h30" stroke="#64748b" strokeWidth="0.6" />
      </g>
      {/* camera + đèn chớp */}
      <rect x="4" y="-74" width="13" height="9" rx="2" fill="#e5e7eb" stroke="#9ca3af" strokeWidth="0.8" />
      <circle cx="13" cy="-69.5" r="2.6" fill="#111827" />
      <circle cx="7" cy="-71.5" r="1.1" fill="#fde68a" />
      {/* bẫy dính vàng */}
      <rect x="-13" y="-58" width="26" height="32" rx="1.5" fill="#f6dc2a" stroke="#b89a06" strokeWidth="1" />
      <path d="M-13 -48h26M-13 -38h26M-4 -58v32M5 -58v32" stroke="#c8a600" strokeWidth="0.5" opacity="0.7" />
      <circle cx="-6" cy="-50" r="1.2" fill="#5b3d22" />
      <circle cx="3" cy="-44" r="1.2" fill="#5b3d22" />
      <circle cx="-2" cy="-33" r="1.2" fill="#5b3d22" />
      <circle cx="8" cy="-31" r="1.2" fill="#5b3d22" />
    </g>
  )
}

/** Cảnh vườn cam đồi núi Cao Phong với trạm bẫy thông minh. */
export function OrchardIllustration({
  className,
  variant = 1,
  showStation = true,
  dusk,
}: {
  className?: string
  variant?: number
  showStation?: boolean
  dusk?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const rand = mulberry32(1000 + variant * 77)
  const rows = [
    { y: 300, s: 0.75, n: 9, off: 0 },
    { y: 340, s: 0.9, n: 8, off: 30 },
    { y: 392, s: 1.1, n: 7, off: 10 },
    { y: 455, s: 1.35, n: 6, off: 45 },
  ]
  const sky = dusk ? ['#f8d9a0', '#eef3e6'] : ['#d7ecdc', '#f3f7ee']
  return (
    <svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" className={cn('h-full w-full', className)} role="img" aria-label="Minh họa vườn cam và trạm giám sát">
      <defs>
        <linearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
        <linearGradient id={`hill${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fbf74" />
          <stop offset="1" stopColor="#5f9a4f" />
        </linearGradient>
      </defs>
      <rect width="800" height="500" fill={`url(#sky${uid})`} />
      <circle cx={variant % 2 ? 640 : 150} cy="95" r="34" fill="#f8e7a8" opacity="0.9" />
      <path d="M0 210 L90 150 L170 190 L260 120 L360 185 L450 140 L560 200 L650 130 L800 190 V500 H0Z" fill="#a9c9b3" opacity="0.7" />
      <path d="M0 250 C120 200 200 230 300 215 C420 195 520 250 640 220 C720 200 770 215 800 225 V500 H0Z" fill="#7fae8c" opacity="0.8" />
      <path d="M0 285 C150 255 300 280 420 265 C560 248 680 285 800 270 V500 H0Z" fill={`url(#hill${uid})`} />
      {rows.map((r, ri) =>
        Array.from({ length: r.n }).map((_, i) => (
          <Tree key={`${ri}-${i}`} x={r.off + (i + 0.5) * (800 / r.n) + (rand() - 0.5) * 14} y={r.y} s={r.s} rand={rand} />
        )),
      )}
      <path d="M0 500 L0 470 C200 455 600 455 800 470 L800 500Z" fill="#4f8a43" opacity="0.6" />
      {showStation && <StationGlyph x={variant % 2 ? 250 : 560} y={430} s={1.5} />}
    </svg>
  )
}

/** Ảnh vườn: minh họa nội bộ hoặc data URL người dùng tải lên. */
export function FarmImage({ imageRef, className }: { imageRef?: string; className?: string }) {
  if (imageRef?.startsWith('data:image/')) {
    return <img src={imageRef} alt="Ảnh vườn" className={cn('h-full w-full object-cover', className)} />
  }
  const variant = Number(imageRef?.split('-')[1] ?? 1) || 1
  return <OrchardIllustration className={className} variant={variant} />
}
