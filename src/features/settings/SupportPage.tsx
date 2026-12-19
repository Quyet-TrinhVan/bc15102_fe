import { ArrowRight, Bug, CircleHelp, KeyRound, ListChecks, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'
import { RiskBadge, StatusBadge } from '@/components/common/Badges'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/misc'
import { RISK_LEVELS, ROLE_META } from '@/config/constants'
import { DEMO_ACCOUNTS } from '@/config/demoAccounts'
import { useSettings } from '@/hooks/queries'
import { thresholdRangeLabel } from '@/utils/risk'

const SCENARIO: { title: string; detail: string; to?: string }[] = [
  { title: 'Đăng nhập', detail: 'Dùng một trong ba tài khoản demo (mật khẩu do Project Owner cung cấp riêng).', to: '/login' },
  { title: 'Xem Dashboard', detail: 'Chỉ số tổng quan, xu hướng, bản đồ trạm, cảnh báo và hoạt động — toàn bộ lấy từ backend.', to: '/dashboard' },
  { title: 'Chọn vườn, lô, trạm', detail: 'Xem phiên bẫy hiện tại, quan sát mới nhất và cấu hình mong muốn của trạm.', to: '/stations' },
  { title: 'Chọn ảnh mẫu hoặc tải ảnh lên', detail: 'Ảnh mẫu thật lưu trong MinIO, hoặc ảnh JPEG/PNG từ máy (tối đa 10 MB).', to: '/ai-detection' },
  { title: 'Chạy nhận diện YOLO', detail: 'Backend chạy mô hình YOLO thật và trả số rầy cùng bounding box.' },
  { title: 'Kiểm tra bounding box', detail: 'Bật/tắt khung, xem ảnh do backend vẽ khung, phóng to để kiểm tra từng vị trí.' },
  { title: 'Xác minh kết quả', detail: 'Xác nhận, hiệu chỉnh (loại khung sai, vẽ khung bị sót) hoặc loại ảnh không hợp lệ.' },
  { title: 'Theo dõi giám sát', detail: 'Lịch sử quan sát đã xác minh; số trên bẫy không cộng dồn giữa các ảnh.', to: '/monitoring' },
  { title: 'Xử lý cảnh báo (nếu phát sinh)', detail: 'Tiếp nhận, giao việc, ghi chú, đính kèm ảnh, hoàn tất với kết quả kiểm tra.', to: '/alerts' },
  { title: 'Ghi nhật ký canh tác', detail: 'Nhật ký kiểm tra liên kết cảnh báo; nhật ký "Thay tấm bẫy" mở phiên bẫy mới.', to: '/journals' },
  { title: 'Lập và tải báo cáo', detail: 'Xem trước, tạo và tải tệp CSV đã lưu trên máy chủ.', to: '/reports' },
  { title: 'Kiểm tra thông báo, đổi vai trò', detail: 'Đánh dấu đã đọc theo từng tài khoản; đăng nhập vai trò khác để xem quyền thay đổi.' },
]

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Vì sao không cộng số rầy của các ảnh trong cùng một tấm bẫy?',
    a: 'Mỗi ảnh cho biết số rầy đang bám trên tấm bẫy tại thời điểm chụp (tích lũy từ lúc thay bẫy). Cộng trực tiếp sẽ đếm trùng. Hệ thống dùng "rầy mới ghi nhận" (chênh lệch giữa hai ảnh liên tiếp trong cùng phiên) và số lớn nhất của từng phiên bẫy.',
  },
  {
    q: 'Kết quả nhận diện có chính xác không?',
    a: 'Số đếm do mô hình YOLO trả về và cần được người dùng xác minh. Bản demo không công bố độ chính xác của mô hình như số liệu đã kiểm chứng.',
  },
  {
    q: 'Hệ thống có khuyến nghị thuốc bảo vệ thực vật không?',
    a: 'Không. Hệ thống chỉ gợi ý các bước kiểm tra hiện trường. Quyết định phòng trừ do cán bộ kỹ thuật BVTV đánh giá.',
  },
  {
    q: 'Dữ liệu được lưu ở đâu?',
    a: 'Trong PostgreSQL và kho ảnh MinIO của backend. Ảnh được trình duyệt tải qua đường dẫn ký ngắn hạn, không lưu lâu dài phía trình duyệt.',
  },
  {
    q: 'Vì sao trạng thái pin, tín hiệu, đồng bộ của trạm hiển thị "Chưa có dữ liệu"?',
    a: 'Bản demo chưa kết nối thiết bị ESP32 thật. Hệ thống không tự tạo số liệu thiết bị; cấu hình lịch chụp chỉ là cấu hình mong muốn, chưa gửi xuống thiết bị.',
  },
]

export default function SupportPage() {
  const settings = useSettings()
  const thresholds = settings.data?.thresholds ?? []
  return (
    <div className="space-y-5">
      <PageHeader title="Hỗ trợ" description="Hướng dẫn sử dụng bản demo AgriGuard AI và kịch bản trình diễn." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <ListChecks className="size-4 text-primary" /> Kịch bản trình diễn
              </CardTitle>
              <CardDescription>12 bước theo luồng nghiệp vụ giám sát rầy chổng cánh với dữ liệu thật</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {SCENARIO.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{i + 1}</span>
                  <div className="min-w-0 flex-1 border-b pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{s.title}</p>
                      {s.to && s.to !== '/login' && (
                        <Link to={s.to} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">
                          Mở <ArrowRight className="size-3" />
                        </Link>
                      )}
                    </div>
                    <p className="text-[13px] text-muted-foreground">{s.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4 text-primary" /> Tài khoản demo
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <div key={a.email} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{a.email}</p>
                    <p className="text-xs text-muted-foreground">Mật khẩu do Project Owner cung cấp</p>
                  </div>
                  <StatusBadge meta={ROLE_META[a.role]} />
                </div>
              ))}
              <p className="flex gap-2 pt-1 text-xs text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /> Xác thực demo (token lưu trong trình duyệt) chỉ phục vụ trình diễn, không phải cơ chế bảo mật cho môi trường production.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bug className="size-4 text-primary" /> Ngưỡng cảnh báo hiện hành
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-[13px]">
              {RISK_LEVELS.map((l) => (
                <div key={l} className="flex items-center justify-between">
                  <RiskBadge level={l} />
                  <span className="text-muted-foreground">{thresholdRangeLabel(l, thresholds) || '—'}</span>
                </div>
              ))}
              <p className="pt-1 text-xs text-muted-foreground">
                Có thể thay đổi tại{' '}
                <Link to="/settings?tab=thresholds" className="text-primary hover:underline">
                  Cài đặt → Ngưỡng cảnh báo
                </Link>
                .
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CircleHelp className="size-4 text-primary" /> Câu hỏi thường gặp
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {FAQ.map((f) => (
                <details key={f.q} className="group rounded-lg border px-3 py-2 open:bg-muted/40">
                  <summary className="cursor-pointer text-[13px] font-medium marker:text-muted-foreground">{f.q}</summary>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
