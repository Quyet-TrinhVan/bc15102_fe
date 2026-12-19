import { useMemo, useState } from 'react'

export type SortDir = 'asc' | 'desc'

export function useSort<T>(items: T[] | undefined, initialKey: keyof T | string, initialDir: SortDir = 'desc', accessors?: Record<string, (item: T) => string | number>) {
  const [key, setKey] = useState<string>(String(initialKey))
  const [dir, setDir] = useState<SortDir>(initialDir)
  const sorted = useMemo(() => {
    if (!items) return []
    const get = accessors?.[key] ?? ((it: T) => (it as Record<string, unknown>)[key] as string | number)
    return [...items].sort((a, b) => {
      const va = get(a)
      const vb = get(b)
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), 'vi')
      return dir === 'asc' ? r : -r
    })
  }, [items, key, dir, accessors])
  const toggle = (k: string) => {
    if (k === key) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setKey(k)
      setDir('desc')
    }
  }
  return { sorted, sortKey: key, sortDir: dir, toggle }
}
