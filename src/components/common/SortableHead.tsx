import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type * as React from 'react'
import { TableHead } from '@/components/ui/table'
import { cn } from '@/utils/cn'

export function SortableHead({
  label,
  sortKey,
  current,
  dir,
  onSort,
  className,
}: {
  label: React.ReactNode
  sortKey: string
  current: string
  dir: 'asc' | 'desc'
  onSort: (k: string) => void
  className?: string
}) {
  const active = current === sortKey
  const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <TableHead className={className} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn('inline-flex items-center gap-1 hover:text-foreground', active && 'text-foreground')}
      >
        {label}
        <Icon className="size-3.5 opacity-70" />
      </button>
    </TableHead>
  )
}
