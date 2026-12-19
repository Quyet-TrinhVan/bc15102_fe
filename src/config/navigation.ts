import {
  Bell,
  BookOpenText,
  ChartNoAxesCombined,
  Cpu,
  FileBarChart2,
  LayoutDashboard,
  MapPinned,
  ScanSearch,
  Settings,
} from 'lucide-react'
import type { ComponentType } from 'react'

export interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  /** Hiển thị bộ chọn khoảng thời gian trên header */
  showRange?: boolean
  badge?: 'alerts'
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard, showRange: true },
  { to: '/farms', label: 'Quản lý vùng trồng', icon: MapPinned },
  { to: '/stations', label: 'Trạm giám sát', icon: Cpu },
  { to: '/ai-detection', label: 'Nhận diện AI', icon: ScanSearch },
  { to: '/monitoring', label: 'Giám sát dịch hại', icon: ChartNoAxesCombined, showRange: true },
  { to: '/alerts', label: 'Cảnh báo', icon: Bell, showRange: true, badge: 'alerts' },
  { to: '/journals', label: 'Nhật ký canh tác', icon: BookOpenText, showRange: true },
  { to: '/reports', label: 'Báo cáo thống kê', icon: FileBarChart2 },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
]

export const EXTRA_CRUMBS: Record<string, string> = {
  profile: 'Hồ sơ cá nhân',
  support: 'Hỗ trợ',
}
