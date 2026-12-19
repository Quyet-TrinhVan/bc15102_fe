import { Bell, BookOpenText, Cpu, RefreshCw, ScanSearch, Settings2, Wrench } from 'lucide-react'
import { Link } from 'react-router'
import type { Activity, ActivityKind } from '@/types'
import { cn } from '@/utils/cn'
import { formatRelative, formatDateTime } from '@/utils/date'

const ICONS: Record<ActivityKind, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  SYNC: { icon: RefreshCw, cls: 'bg-sky-50 text-sky-700' },
  DETECTION: { icon: ScanSearch, cls: 'bg-primary-soft text-primary' },
  ALERT: { icon: Bell, cls: 'bg-red-50 text-red-600' },
  TRAP_REPLACEMENT: { icon: Cpu, cls: 'bg-yellow-50 text-yellow-700' },
  JOURNAL: { icon: BookOpenText, cls: 'bg-green-50 text-green-700' },
  MAINTENANCE: { icon: Wrench, cls: 'bg-slate-100 text-slate-600' },
  SYSTEM: { icon: Settings2, cls: 'bg-slate-100 text-slate-600' },
}

export function ActivityFeed({ items }: { items: Activity[] }) {
  return (
    <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-border">
      {items.map((a) => {
        const meta = ICONS[a.kind]
        const Icon = meta.icon
        const body = (
          <>
            <p className="text-[13px] leading-snug font-medium text-foreground">{a.title}</p>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.description}</p>
            <p className="mt-1 text-[11px] text-muted-foreground/80" title={formatDateTime(a.createdAt)}>
              {formatRelative(a.createdAt)} · {a.actorName}
            </p>
          </>
        )
        return (
          <li key={a.id} className="relative flex gap-3">
            <span className={cn('relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card', meta.cls)}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              {a.link ? (
                <Link to={a.link} className="block rounded-md hover:opacity-80">
                  {body}
                </Link>
              ) : (
                body
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
