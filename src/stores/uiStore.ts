import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type RangePreset = '7d' | '14d' | '30d' | '90d' | 'custom'

interface UiState {
  sidebarCollapsed: boolean
  mobileNavOpen: boolean
  /** Bộ lọc vườn toàn cục ở header ("ALL" = toàn vùng) */
  farmId: string
  rangePreset: RangePreset
  customFrom: string
  customTo: string
  toggleSidebar: () => void
  setMobileNav: (open: boolean) => void
  setFarmId: (id: string) => void
  setRange: (preset: RangePreset, from?: string, to?: string) => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      farmId: 'ALL',
      rangePreset: '30d',
      customFrom: '',
      customTo: '',
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNav: (open) => set({ mobileNavOpen: open }),
      setFarmId: (farmId) => set({ farmId }),
      setRange: (rangePreset, from, to) =>
        set((s) => ({ rangePreset, customFrom: from ?? s.customFrom, customTo: to ?? s.customTo })),
    }),
    {
      name: 'agriguard.ui',
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        farmId: s.farmId,
        rangePreset: s.rangePreset,
        customFrom: s.customFrom,
        customTo: s.customTo,
      }),
    },
  ),
)
