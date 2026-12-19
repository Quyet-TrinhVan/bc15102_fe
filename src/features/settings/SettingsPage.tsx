import {
  Bell,
  CalendarClock,
  Database,
  Gauge,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserCircle2,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FormField } from '@/components/common/FormField'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Checkbox, Switch } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Avatar, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/misc'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ALL_PERMISSIONS, CAPTURE_FREQUENCY_META, PERMISSION_META, RISK_META, ROLE_META } from '@/config/constants'
import { isMockMode } from '@/config/env'
import { useRoles, useSettings, useStorageInfo, useUsers } from '@/hooks/queries'
import { useApiMutation } from '@/hooks/useApiMutation'
import { settingsService, userService } from '@/services'
import { useAuthStore, useCurrentUser, usePermission } from '@/stores/authStore'
import type { AlertThreshold, CaptureFrequency, MonitoringScheduleSettings, NotificationSettings, Permission, Role, RiskLevel, User } from '@/types'
import { formatDateTime, formatRelative } from '@/utils/date'
import { thresholdRangeLabel } from '@/utils/risk'
import { UserFormDialog } from './components/UserFormDialog'

const ALL_TABS = [
  { id: 'general', label: 'Tài khoản', icon: UserCircle2 },
  { id: 'users', label: 'Người dùng', icon: Users },
  { id: 'roles', label: 'Vai trò & quyền', icon: ShieldCheck },
  { id: 'thresholds', label: 'Ngưỡng cảnh báo', icon: Gauge },
  { id: 'schedule', label: 'Lịch giám sát', icon: CalendarClock },
  { id: 'notifications', label: 'Thông báo', icon: Bell },
  { id: 'data', label: 'Dữ liệu demo', icon: Database },
] as const
/** Ở chế độ API: không có quản lý dung lượng/khôi phục dữ liệu demo (DEFERRED) → ẩn tab "Dữ liệu demo". */
const TABS = isMockMode ? ALL_TABS : ALL_TABS.filter((t) => t.id !== 'data')

export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') ?? 'general'
  const tab = TABS.some((t) => t.id === requested) ? requested : 'general'
  const setTab = (t: string) => setParams({ tab: t }, { replace: true })
  return (
    <div className="space-y-5">
      <PageHeader
        title="Cài đặt"
        description={isMockMode ? 'Quản lý tài khoản, phân quyền, ngưỡng cảnh báo, lịch giám sát, thông báo và dữ liệu demo.' : 'Tài khoản demo, vai trò & quyền, ngưỡng cảnh báo, lịch giám sát và thông báo.'}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
          <TabsList className="h-10 w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="h-8 gap-1.5">
                <t.icon className="size-4" /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="general" className="mt-4">
          <GeneralTab />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersTab />
        </TabsContent>
        <TabsContent value="roles" className="mt-4">
          <RolesTab />
        </TabsContent>
        <TabsContent value="thresholds" className="mt-4">
          <ThresholdsTab />
        </TabsContent>
        <TabsContent value="schedule" className="mt-4">
          <ScheduleTab />
        </TabsContent>
        <TabsContent value="notifications" className="mt-4">
          <NotificationsTab />
        </TabsContent>
        {isMockMode && (
          <TabsContent value="data" className="mt-4">
            <DataTab />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}

function ReadOnlyNote({ text = 'Vai trò hiện tại chỉ được xem mục này.' }: { text?: string }) {
  return <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{text}</p>
}

/* ---------------- Tài khoản ---------------- */
function GeneralTab() {
  const user = useCurrentUser()
  const role = useAuthStore((s) => s.session?.role)
  if (!user) return null
  return (
    <Card className="max-w-3xl">
      <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <Avatar name={user.fullName} color={user.avatarColor} className="size-16 text-lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-lg font-semibold">{user.fullName}</p>
          <p className="text-sm text-muted-foreground">
            {user.title} · {user.organization}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <StatusBadge meta={ROLE_META[user.roleCode]} />
            <span className="text-xs text-muted-foreground">{role?.permissions.length ?? 0} quyền thao tác</span>
          </div>
        </div>
        <Button variant="outline" asChild>
          <Link to="/profile">
            <Pencil /> {isMockMode ? 'Hồ sơ & mật khẩu' : 'Hồ sơ'}
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

/* ---------------- Người dùng ---------------- */
function UsersTab() {
  const canManage = usePermission('users:manage')
  const me = useCurrentUser()
  const users = useUsers()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<User>()
  const [deleting, setDeleting] = useState<User>()
  const remove = useApiMutation((u: User) => userService.remove(u.id), { success: 'Đã xóa người dùng', onSuccess: () => setDeleting(undefined) })

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div>
          <CardTitle>Người dùng demo</CardTitle>
          <CardDescription>Tài khoản dùng để trình diễn theo từng vai trò</CardDescription>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(undefined)
              setFormOpen(true)
            }}
          >
            <Plus /> Thêm người dùng
          </Button>
        )}
      </CardHeader>
      {!canManage && (
        <div className="px-5 pb-3">
          <ReadOnlyNote
            text={
              isMockMode
                ? 'Chỉ Quản trị viên được thêm, sửa hoặc xóa người dùng.'
                : 'Danh sách chỉ đọc: tài khoản demo được cấu hình trên máy chủ, bản demo chưa có chức năng thêm/sửa/xóa người dùng.'
            }
          />
        </div>
      )}
      {users.isLoading ? (
        <TableSkeleton cols={5} />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => users.refetch()} />
      ) : !users.data?.length ? (
        <EmptyState title="Chưa có người dùng" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Người dùng</TableHead>
              <TableHead>Vai trò</TableHead>
              <TableHead>Đơn vị</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Đăng nhập gần nhất</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.data.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar name={u.fullName} color={u.avatarColor} />
                    <div className="min-w-0">
                      <p className="font-medium">
                        {u.fullName} {u.id === me?.id && <span className="text-xs font-normal text-muted-foreground">(bạn)</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge meta={ROLE_META[u.roleCode]} />
                </TableCell>
                <TableCell className="text-[13px]">
                  {u.title}
                  <p className="text-xs text-muted-foreground">{u.organization}</p>
                </TableCell>
                <TableCell>
                  <StatusBadge meta={u.status === 'ACTIVE' ? { label: 'Đang hoạt động', tone: 'success' } : { label: 'Tạm khóa', tone: 'neutral' }} />
                </TableCell>
                <TableCell className="text-[13px] whitespace-nowrap">{u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Chưa đăng nhập'}</TableCell>
                {canManage && (
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Sửa ${u.fullName}`}
                        onClick={() => {
                          setEditing(u)
                          setFormOpen(true)
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Xóa ${u.fullName}`}
                        className="text-destructive hover:text-destructive"
                        disabled={u.id === me?.id}
                        onClick={() => setDeleting(u)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <UserFormDialog open={formOpen} onOpenChange={setFormOpen} user={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Xóa người dùng?"
        description={`Tài khoản ${deleting?.fullName ?? ''} sẽ không thể đăng nhập vào bản demo. Lịch sử thao tác vẫn được giữ.`}
        confirmLabel="Xóa người dùng"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Card>
  )
}

/* ---------------- Vai trò & quyền ---------------- */
function RolesTab() {
  const canManage = usePermission('users:manage')
  const roles = useRoles()
  const refresh = useAuthStore((s) => s.refresh)
  const update = useApiMutation((p: { role: Role; permissions: Permission[] }) => userService.updateRolePermissions(p.role.code, p.permissions), {
    success: (r) => `Đã cập nhật quyền của vai trò ${r.name}`,
    onSuccess: () => void refresh(),
  })
  // Chế độ API: chỉ liệt kê quyền máy chủ thực sự cấp (nguồn sự thật là backend), kèm mã quyền nếu giao diện chưa có nhãn.
  const perms: Permission[] = isMockMode ? ALL_PERMISSIONS : [...new Set((roles.data ?? []).flatMap((r) => r.permissions))]
  const meta = (p: Permission) => PERMISSION_META[p] ?? { label: p, group: 'Khác' }
  const groups = [...new Set(perms.map((p) => meta(p).group))]

  const toggle = (role: Role, perm: Permission, on: boolean) => {
    const permissions = on ? [...role.permissions, perm] : role.permissions.filter((p) => p !== perm)
    update.mutate({ role, permissions })
  }

  if (roles.isLoading) return <Skeleton className="h-96" />
  if (roles.isError) return <ErrorState error={roles.error} onRetry={() => roles.refetch()} />
  const list = roles.data ?? []
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div>
          <CardTitle>Ma trận phân quyền</CardTitle>
          <CardDescription>
            {isMockMode
              ? 'Giao diện và thao tác được hiển thị theo quyền của vai trò đăng nhập (mô phỏng phân quyền phía máy chủ)'
              : 'Quyền do máy chủ cấp và kiểm tra trên từng API; giao diện chỉ ẩn/hiện thao tác theo quyền này'}
          </CardDescription>
        </div>
      </CardHeader>
      {!canManage && (
        <div className="px-5 pb-3">
          <ReadOnlyNote text={isMockMode ? 'Chỉ Quản trị viên được thay đổi phân quyền.' : 'Chỉ đọc: bản demo chưa có chức năng chỉnh sửa phân quyền.'} />
        </div>
      )}
      <div className="grid gap-3 px-5 pb-4 md:grid-cols-3">
        {list.map((r) => (
          <div key={r.id} className="rounded-lg border p-3">
            <StatusBadge meta={ROLE_META[r.code]} />
            <p className="mt-1.5 text-[13px] text-muted-foreground">{r.description}</p>
          </div>
        ))}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Quyền</TableHead>
            {list.map((r) => (
              <TableHead key={r.id} className="text-center">
                {r.name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((g) => [
            <TableRow key={g} className="bg-muted/50 hover:bg-muted/50">
              <TableCell colSpan={list.length + 1} className="py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {g}
              </TableCell>
            </TableRow>,
            ...perms.filter((p) => meta(p).group === g).map((p) => (
              <TableRow key={p}>
                <TableCell className="text-[13px]">{meta(p).label}</TableCell>
                {list.map((r) => {
                  const locked = r.code === 'ADMIN' && p === 'users:manage'
                  return (
                    <TableCell key={r.id} className="text-center">
                      <Checkbox
                        checked={r.permissions.includes(p)}
                        disabled={!canManage || locked || update.isPending}
                        onCheckedChange={(v) => toggle(r, p, v === true)}
                        aria-label={`${r.name}: ${meta(p).label}`}
                      />
                    </TableCell>
                  )
                })}
              </TableRow>
            )),
          ])}
        </TableBody>
      </Table>
    </Card>
  )
}

/* ---------------- Ngưỡng cảnh báo ---------------- */
function ThresholdsTab() {
  const can = usePermission('settings:thresholds')
  const q = useSettings()
  const [draft, setDraft] = useState<AlertThreshold[]>([])
  const [error, setError] = useState<string>()
  useEffect(() => {
    if (q.data) setDraft([...q.data.thresholds].sort((a, b) => a.minCount - b.minCount))
  }, [q.data])
  const save = useApiMutation((t: AlertThreshold[]) => settingsService.updateThresholds(t), {
    success: 'Đã lưu ngưỡng cảnh báo và tính lại mức của các bản ghi',
  })

  const setMin = (level: RiskLevel, v: string) => setDraft((d) => d.map((t) => (t.level === level ? { ...t, minCount: v === '' ? Number.NaN : Number(v) } : t)))
  const setDesc = (level: RiskLevel, v: string) => setDraft((d) => d.map((t) => (t.level === level ? { ...t, description: v } : t)))

  const submit = () => {
    for (let i = 0; i < draft.length; i++) {
      const t = draft[i]
      if (!Number.isInteger(t.minCount) || t.minCount < 0 || t.minCount > 999) return setError(`Ngưỡng mức "${RISK_META[t.level].label}" phải là số nguyên 0–999`)
      if (i > 0 && t.minCount <= draft[i - 1].minCount) return setError('Ngưỡng của mức sau phải lớn hơn mức trước')
    }
    setError(undefined)
    save.mutate(draft)
  }

  if (q.isLoading) return <Skeleton className="h-80" />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const valid = draft.every((t) => Number.isFinite(t.minCount))
  return (
    <Card className="max-w-4xl">
      <CardHeader>
        <div>
          <CardTitle>Ngưỡng cảnh báo theo số rầy trên một tấm bẫy</CardTitle>
          <CardDescription>Áp dụng cho rầy chổng cánh (Diaphorina citri). Ngưỡng là cấu hình demo, cần được cán bộ kỹ thuật hiệu chỉnh theo thực tế vùng trồng.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {q.data?.thresholdsDemoDefault && (
          <p className="rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
            Đang dùng ngưỡng mặc định của bản demo (DEMO_DEFAULT), chưa được chuyên gia BVTV xác nhận cho vùng trồng.
          </p>
        )}
        {!can && <ReadOnlyNote text="Chỉ Quản trị viên được thay đổi ngưỡng cảnh báo." />}
        <div className="divide-y rounded-lg border">
          {draft.map((t) => (
            <div key={t.level} className="grid gap-3 p-4 md:grid-cols-[170px_140px_minmax(0,1fr)] md:items-center">
              <div className="space-y-1">
                <RiskBadge level={t.level} size="md" />
                <p className="text-xs text-muted-foreground">{valid ? thresholdRangeLabel(t.level, draft) : '—'}</p>
              </div>
              <FormField label="Từ (con/bẫy)" htmlFor={`th-${t.level}`}>
                <Input
                  id={`th-${t.level}`}
                  type="number"
                  min={0}
                  value={Number.isFinite(t.minCount) ? t.minCount : ''}
                  disabled={!can || t.level === 'NORMAL'}
                  onChange={(e) => setMin(t.level, e.target.value)}
                />
              </FormField>
              <FormField label="Mô tả" htmlFor={`thd-${t.level}`}>
                <Input id={`thd-${t.level}`} value={t.description} maxLength={160} disabled={!can} onChange={(e) => setDesc(t.level, e.target.value)} />
              </FormField>
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Mức rủi ro của bản ghi giám sát được tính theo ngưỡng hiện hành khi hiển thị. Cảnh báo đã phát sinh giữ nguyên mức và ngưỡng tại thời điểm phát sinh để đảm bảo truy vết; không tự đóng cảnh báo.
        </p>
        {can && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => q.data && setDraft([...q.data.thresholds].sort((a, b) => a.minCount - b.minCount))}>
              Hoàn tác
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu ngưỡng
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ---------------- Lịch giám sát ---------------- */
function ScheduleTab() {
  const can = usePermission('settings:schedule')
  const q = useSettings()
  const [draft, setDraft] = useState<MonitoringScheduleSettings>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  useEffect(() => {
    if (q.data) setDraft(q.data.schedule)
  }, [q.data])
  const save = useApiMutation((s: MonitoringScheduleSettings) => settingsService.updateSchedule(s), { success: 'Đã lưu lịch giám sát' })

  if (q.isLoading || !draft) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-72" />
  const set = <K extends keyof MonitoringScheduleSettings>(k: K, v: MonitoringScheduleSettings[K]) => setDraft({ ...draft, [k]: v })

  const submit = () => {
    const e: Record<string, string> = {}
    const times = draft.defaultCaptureTimes
    if (times.length === 0) e.times = 'Cần ít nhất một giờ chụp'
    else if (times.some((t) => !/^\d{2}:\d{2}$/.test(t))) e.times = 'Giờ chụp không hợp lệ'
    else if (new Set(times).size !== times.length) e.times = 'Giờ chụp bị trùng'
    if (!Number.isInteger(draft.trapReplacementDays) || draft.trapReplacementDays < 3 || draft.trapReplacementDays > 60) e.days = 'Chu kỳ thay bẫy từ 3 đến 60 ngày'
    if (!Number.isInteger(draft.syncReminderHours) || draft.syncReminderHours < 1 || draft.syncReminderHours > 168) e.hours = 'Từ 1 đến 168 giờ'
    setErrors(e)
    if (Object.keys(e).length === 0) save.mutate({ ...draft, defaultCaptureTimes: [...times].sort() })
  }

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <div>
          <CardTitle>Lịch giám sát mặc định</CardTitle>
          <CardDescription>Áp dụng cho trạm mới; từng trạm có thể cấu hình riêng. Chỉ lưu trên máy chủ — bản demo chưa gửi lịch xuống thiết bị.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!can && <ReadOnlyNote text="Cán bộ kỹ thuật hoặc Quản trị viên được thay đổi lịch giám sát." />}
        <FormField label="Giờ chụp ảnh trong ngày" error={errors.times} hint="Nên chụp vào buổi sáng, ánh sáng ổn định">
          <div className="flex flex-wrap items-center gap-2">
            {draft.defaultCaptureTimes.map((t, i) => (
              <div key={i} className="flex items-center gap-1">
                <Input
                  type="time"
                  value={t}
                  disabled={!can}
                  className="w-32"
                  aria-label={`Giờ chụp ${i + 1}`}
                  onChange={(e) => set('defaultCaptureTimes', draft.defaultCaptureTimes.map((x, j) => (j === i ? e.target.value : x)))}
                />
                {can && draft.defaultCaptureTimes.length > 1 && (
                  <Button variant="ghost" size="icon-sm" aria-label="Bỏ giờ chụp" onClick={() => set('defaultCaptureTimes', draft.defaultCaptureTimes.filter((_, j) => j !== i))}>
                    <X />
                  </Button>
                )}
              </div>
            ))}
            {can && draft.defaultCaptureTimes.length < 4 && (
              <Button variant="outline" size="sm" onClick={() => set('defaultCaptureTimes', [...draft.defaultCaptureTimes, '16:00'])}>
                <Plus /> Thêm giờ
              </Button>
            )}
          </div>
        </FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Tần suất chụp">
            <Select value={draft.defaultFrequency} onValueChange={(v) => set('defaultFrequency', v as CaptureFrequency)} disabled={!can}>
              <SelectTrigger aria-label="Tần suất chụp">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CAPTURE_FREQUENCY_META) as CaptureFrequency[]).map((f) => (
                  <SelectItem key={f} value={f}>
                    {CAPTURE_FREQUENCY_META[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Chu kỳ thay bẫy (ngày)" htmlFor="sc-days" error={errors.days}>
            <Input id="sc-days" type="number" min={3} max={60} disabled={!can} value={draft.trapReplacementDays} onChange={(e) => set('trapReplacementDays', Number(e.target.value))} />
          </FormField>
          <FormField label="Nhắc khi chưa đồng bộ (giờ)" htmlFor="sc-hours" error={errors.hours}>
            <Input id="sc-hours" type="number" min={1} max={168} disabled={!can} value={draft.syncReminderHours} onChange={(e) => set('syncReminderHours', Number(e.target.value))} />
          </FormField>
        </div>
        {can && (
          <div className="flex justify-end">
            <Button onClick={submit} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu lịch giám sát
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ---------------- Thông báo ---------------- */
function NotificationsTab() {
  // SET-03 (cài đặt thông báo) dùng quyền settings:thresholds phía máy chủ.
  const can = usePermission('settings:thresholds')
  const q = useSettings()
  const [draft, setDraft] = useState<NotificationSettings>()
  useEffect(() => {
    if (q.data) setDraft(q.data.notifications)
  }, [q.data])
  const save = useApiMutation((s: NotificationSettings) => settingsService.updateNotifications(s), { success: 'Đã lưu cài đặt thông báo' })
  if (q.isLoading || !draft) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-72" />
  const set = <K extends keyof NotificationSettings>(k: K, v: NotificationSettings[K]) => setDraft({ ...draft, [k]: v })

  const rows: { key: 'inApp' | 'emailSimulated' | 'smsSimulated' | 'dailyDigest'; label: string; hint: string }[] = [
    { key: 'inApp', label: 'Thông báo trong ứng dụng', hint: 'Hiển thị ở biểu tượng chuông trên thanh tiêu đề' },
    { key: 'emailSimulated', label: 'Email', hint: 'Chỉ lưu tùy chọn — bản demo không gửi email' },
    { key: 'smsSimulated', label: 'SMS', hint: 'Chỉ lưu tùy chọn — bản demo không gửi SMS' },
    { key: 'dailyDigest', label: 'Bản tin tổng hợp hằng ngày', hint: 'Chỉ lưu tùy chọn — bản demo chưa gửi bản tin' },
  ]
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <div>
          <CardTitle>Thông báo & phát sinh cảnh báo</CardTitle>
          <CardDescription>Kênh nhận thông báo và mức tối thiểu để hệ thống tạo cảnh báo mới</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!can && <ReadOnlyNote text="Chỉ Quản trị viên được thay đổi cài đặt thông báo." />}
        <div className="divide-y rounded-lg border">
          {rows.map((r) => (
            <label key={r.key} className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
              <span>
                <span className="block text-sm font-medium">{r.label}</span>
                <span className="block text-xs text-muted-foreground">{r.hint}</span>
              </span>
              <Switch checked={draft[r.key]} disabled={!can} onCheckedChange={(v) => set(r.key, v)} aria-label={r.label} />
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Giờ gửi bản tin" htmlFor="nt-digest">
            <Input id="nt-digest" type="time" disabled={!can || !draft.dailyDigest} value={draft.digestTime} onChange={(e) => set('digestTime', e.target.value)} />
          </FormField>
          <FormField label="Mức tối thiểu phát sinh cảnh báo" hint="Bản ghi dưới mức này chỉ được lưu, không tạo cảnh báo">
            <Select value={draft.minAlertLevel} disabled={!can} onValueChange={(v) => set('minAlertLevel', v as RiskLevel)}>
              <SelectTrigger aria-label="Mức tối thiểu">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['WATCH', 'WARNING', 'CRITICAL'] as RiskLevel[]).map((l) => (
                  <SelectItem key={l} value={l}>
                    {RISK_META[l].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>
        {can && (
          <div className="flex justify-end">
            <Button
              onClick={() => (/^\d{2}:\d{2}$/.test(draft.digestTime) ? save.mutate(draft) : toast.error('Giờ gửi bản tin không hợp lệ'))}
              disabled={save.isPending}
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Lưu cài đặt
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ---------------- Dữ liệu demo ---------------- */
function DataTab() {
  const can = usePermission('demo:reset')
  const info = useStorageInfo()
  const refresh = useAuthStore((s) => s.refresh)
  const expire = useAuthStore((s) => s.expire)
  const [confirm, setConfirm] = useState(false)
  const reset = useApiMutation(() => settingsService.resetDemoData(), {
    success: 'Đã khôi phục dữ liệu demo ban đầu',
    onSuccess: async () => {
      setConfirm(false)
      try {
        await refresh()
      } catch {
        expire()
      }
    },
  })
  return (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Dữ liệu lưu trên trình duyệt</CardTitle>
            <CardDescription>Bản demo dùng LocalStorage, không có máy chủ hay cơ sở dữ liệu thật</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {info.isLoading ? (
            <Skeleton className="h-48" />
          ) : info.isError ? (
            <ErrorState error={info.error} onRetry={() => info.refetch()} />
          ) : info.data ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Dung lượng</p>
                  <p className="font-semibold">{(info.data.bytes / 1024).toFixed(0)} KB</p>
                </div>
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Khởi tạo lúc</p>
                  <p className="font-semibold">{formatDateTime(info.data.seededAt)}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                {Object.entries(info.data.counts).map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-dashed py-1">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="tabular font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Khôi phục dữ liệu demo</CardTitle>
            <CardDescription>Đưa hệ thống về trạng thái ban đầu để trình diễn lại kịch bản</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Xóa mọi thay đổi: kết quả nhận diện đã lưu, cảnh báo, nhật ký, báo cáo, người dùng thêm mới.</li>
            <li>Tạo lại 30 ngày dữ liệu giám sát mẫu tính đến hôm nay.</li>
            <li>Phiên đăng nhập hiện tại được giữ nguyên.</li>
          </ul>
          {can ? (
            <Button variant="destructive" onClick={() => setConfirm(true)}>
              <RotateCcw /> Khôi phục dữ liệu demo
            </Button>
          ) : (
            <ReadOnlyNote text="Vai trò hiện tại không được khôi phục dữ liệu demo." />
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Khôi phục dữ liệu demo?"
        description="Toàn bộ dữ liệu đã thay đổi trên trình duyệt này sẽ bị thay bằng dữ liệu mẫu ban đầu. Thao tác không thể hoàn tác."
        confirmLabel="Khôi phục"
        destructive
        loading={reset.isPending}
        onConfirm={() => reset.mutate(undefined)}
      />
    </div>
  )
}
