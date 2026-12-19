import { AlertOctagon, AlertTriangle, CheckCircle2, Eye } from 'lucide-react'
import type * as React from 'react'
import { RISK_META, type Tone } from '@/config/constants'
import type { RiskLevel } from '@/types'
import { cn } from '@/utils/cn'

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  success: 'bg-green-50 text-green-700 ring-green-200',
  warning: 'bg-yellow-50 text-yellow-800 ring-yellow-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  primary: 'bg-primary-soft text-primary ring-primary/20',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
}

export function Badge({
  tone = 'neutral',
  className,
  dot,
  children,
}: {
  tone?: Tone
  className?: string
  dot?: boolean
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONE_CLASS[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function StatusBadge({ meta, className }: { meta: { label: string; tone: Tone }; className?: string }) {
  return (
    <Badge tone={meta.tone} dot className={className}>
      {meta.label}
    </Badge>
  )
}

const RISK_ICON: Record<RiskLevel, React.ComponentType<{ className?: string }>> = {
  NORMAL: CheckCircle2,
  WATCH: Eye,
  WARNING: AlertTriangle,
  CRITICAL: AlertOctagon,
}

/** Mức cảnh báo: thể hiện bằng CẢ màu sắc, biểu tượng và văn bản. */
export function RiskBadge({ level, className, size = 'sm' }: { level: RiskLevel; className?: string; size?: 'sm' | 'md' }) {
  const meta = RISK_META[level]
  const Icon = RISK_ICON[level]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md font-semibold whitespace-nowrap ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-[13px]',
        className,
      )}
      style={{ backgroundColor: meta.soft, color: meta.text, ['--tw-ring-color' as string]: `${meta.color}55` }}
    >
      <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} />
      {meta.label}
    </span>
  )
}

export function RiskDot({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <span
      className={cn('inline-block size-2.5 shrink-0 rounded-full ring-2 ring-white', className)}
      style={{ backgroundColor: RISK_META[level].color }}
      aria-label={RISK_META[level].label}
    />
  )
}

export function DemoTag({ className, children = 'Dữ liệu demo' }: { className?: string; children?: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-dashed border-secondary bg-secondary/15 px-2 py-0.5 text-[11px] font-medium text-[#7a5d00]',
        className,
      )}
    >
      {children}
    </span>
  )
}
