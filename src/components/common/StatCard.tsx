import type * as React from 'react'
import { Link } from 'react-router'
import { Skeleton } from '@/components/ui/misc'
import { cn } from '@/utils/cn'

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'primary',
  to,
  loading,
  className,
}: {
  label: string
  value: React.ReactNode
  icon: React.ComponentType<{ className?: string }>
  hint?: React.ReactNode
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'orange' | 'info'
  to?: string
  loading?: boolean
  className?: string
}) {
  const toneClass = {
    primary: 'bg-primary-soft text-primary',
    success: 'bg-green-50 text-green-700',
    warning: 'bg-yellow-50 text-yellow-700',
    danger: 'bg-red-50 text-red-600',
    orange: 'bg-orange-50 text-orange-600',
    info: 'bg-sky-50 text-sky-700',
  }[tone]
  const body = (
    <div
      className={cn(
        'group flex h-full flex-col justify-between gap-3 rounded-xl border bg-card p-4 shadow-xs transition',
        to && 'hover:border-primary/30 hover:shadow-sm',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] leading-snug font-medium text-muted-foreground">{label}</p>
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', toneClass)}>
          <Icon className="size-4" />
        </span>
      </div>
      <div>
        {loading ? (
          <Skeleton className="h-7 w-16" />
        ) : (
          <p className="tabular text-2xl leading-none font-semibold tracking-tight">{value}</p>
        )}
        {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
  return to ? (
    <Link to={to} className="block h-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  )
}
