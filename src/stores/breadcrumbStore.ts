import { useEffect } from 'react'
import { create } from 'zustand'

interface CrumbState {
  labels: Record<string, string>
  set: (path: string, label: string) => void
}

export const useCrumbStore = create<CrumbState>((set) => ({
  labels: {},
  set: (path, label) => set((s) => ({ labels: { ...s.labels, [path]: label } })),
}))

/** Trang chi tiết đặt nhãn breadcrumb cho đường dẫn hiện tại (vd: mã trạm). */
export function useBreadcrumbLabel(path: string, label?: string) {
  const setLabel = useCrumbStore((s) => s.set)
  useEffect(() => {
    if (label) setLabel(path, label)
  }, [path, label, setLabel])
}
