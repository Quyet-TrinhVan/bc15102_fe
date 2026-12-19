import { useEffect, useMemo, useState } from 'react'

export function usePagination<T>(items: T[], pageSize = 10, resetKey?: unknown) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  useEffect(() => {
    setPage(1)
  }, [resetKey])
  const current = Math.min(page, pageCount)
  const pageItems = useMemo(() => items.slice((current - 1) * pageSize, current * pageSize), [items, current, pageSize])
  return { page: current, pageCount, setPage, pageItems, total: items.length, pageSize }
}
