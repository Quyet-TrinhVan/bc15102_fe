import type * as React from 'react'
import { usePermission } from '@/stores/authStore'
import type { Permission } from '@/types'

/** Hiển thị nội dung theo quyền của vai trò hiện tại. */
export function Can({ permission, children, fallback = null }: { permission: Permission; children: React.ReactNode; fallback?: React.ReactNode }) {
  const allowed = usePermission(permission)
  return <>{allowed ? children : fallback}</>
}
