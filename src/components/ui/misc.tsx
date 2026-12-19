import { Avatar as AvatarPrimitive, Progress as ProgressPrimitive } from 'radix-ui'
import * as React from 'react'
import { cn } from '@/utils/cn'
import { initials } from '@/utils/format'

function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card" className={cn('rounded-xl border bg-card text-card-foreground shadow-xs', className)} {...props} />
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3', className)} {...props} />
}

function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 className={cn('text-[15px] font-semibold leading-snug', className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p className={cn('mt-0.5 text-[13px] text-muted-foreground', className)} {...props} />
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />
}

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('animate-pulse rounded-md bg-[#e8ede9]', className)} {...props} />
}

function Separator({ className, vertical, ...props }: React.ComponentProps<'div'> & { vertical?: boolean }) {
  return <div role="separator" className={cn('shrink-0 bg-border', vertical ? 'w-px self-stretch' : 'h-px w-full', className)} {...props} />
}

function Avatar({ name, color, className }: { name: string; color?: string; className?: string }) {
  return (
    <AvatarPrimitive.Root className={cn('relative inline-flex size-8 shrink-0 overflow-hidden rounded-full', className)}>
      <AvatarPrimitive.Fallback
        className="flex size-full items-center justify-center text-[12px] font-semibold text-white"
        style={{ backgroundColor: color ?? '#1D633D' }}
      >
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}

function Progress({ value, className, indicatorClassName }: { value: number; className?: string; indicatorClassName?: string }) {
  return (
    <ProgressPrimitive.Root className={cn('relative h-2 w-full overflow-hidden rounded-full bg-muted', className)} value={value}>
      <ProgressPrimitive.Indicator
        className={cn('h-full bg-primary transition-transform duration-500', indicatorClassName)}
        style={{ transform: `translateX(-${100 - Math.max(0, Math.min(100, value))}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return <kbd className={cn('rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground', className)} {...props} />
}

export { Avatar, Card, CardContent, CardDescription, CardHeader, CardTitle, Kbd, Progress, Separator, Skeleton }
