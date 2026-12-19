/**
 * Mock data seed — Vườn cam Cao Phong (DỮ LIỆU DEMO).
 *
 * Dữ liệu 30 ngày được sinh lùi từ "ngày neo" (mặc định: hôm nay; có thể cố định bằng
 * VITE_DEMO_ANCHOR_DATE). 7 ngày cuối khớp bảng dữ liệu mẫu trong đặc tả:
 *   CP-01: 1, 2, 3, 4, 5, 6, 8   |   CP-02: 0, 1, 1, 1, 2, 2, 2
 *
 * Số rầy trên ảnh là số đang bám trên tấm bẫy (tích lũy trong một phiên bẫy).
 * Khi thay bẫy, phiên mới bắt đầu và số đếm quay về 0.
 */
import { env } from '@/config/env'
import { DETECTION_TARGET } from '@/config/constants'
import type {
  Activity,
  Alert,
  AlertHistoryEntry,
  CaptureImage,
  DetectionResult,
  FarmJournal,
  JournalType,
  MaintenanceRecord,
  MonitoringRecord,
  Notification,
  Station,
  TrapSession,
  User,
  VerificationStatus,
} from '@/types'
import { alertMessage, alertTitle, evaluateAlertRule } from '@/utils/alertRules'
import { addDays, atTime, fromISODate, startOfDay, toISODate } from '@/utils/date'
import { mulberry32 } from '@/utils/random'
import { thresholdRangeLabel } from '@/utils/risk'
import { avgConfidence, buildDemoBoxes, countBoxes } from '../detection'
import type { DbState } from '../storage/db'
import { DB_VERSION } from '../storage/db'
import { makeTrapRef, seedFromString, TRAP_IMAGE_HEIGHT, TRAP_IMAGE_WIDTH } from '../trapImage'
import { DEFAULT_ROLES, IDS, defaultSettings } from './constants'

interface SessionPlan {
  key: string
  startDay: number // ngày lắp tấm bẫy (offset so với ngày neo, buổi chiều)
  counts: number[] // số rầy trên bẫy theo ngày chụp kế tiếp
}

const PLAN: Record<string, { code: string; sessions: SessionPlan[] }> = {
  [IDS.stationCP01]: {
    code: 'CP-01',
    sessions: [
      { key: '1', startDay: -30, counts: [0, 1, 1, 2, 3, 3, 4, 5, 6, 7] },
      { key: '2', startDay: -20, counts: [0, 1, 2, 2, 3, 4, 5, 5, 6, 7, 7, 7, 7] },
      { key: '3', startDay: -7, counts: [1, 2, 3, 4, 5, 6, 8] },
    ],
  },
  [IDS.stationCP02]: {
    code: 'CP-02',
    sessions: [
      { key: '1', startDay: -30, counts: [0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 4] },
      { key: '2', startDay: -18, counts: [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 5] },
      { key: '3', startDay: -7, counts: [0, 1, 1, 1, 2, 2, 2] },
    ],
  },
}

function resolveAnchor(): Date {
  if (env.demoAnchorDate && /^\d{4}-\d{2}-\d{2}$/.test(env.demoAnchorDate)) return fromISODate(env.demoAnchorDate)
  const now = new Date()
  // Nếu chưa tới giờ chụp + đồng bộ buổi sáng, ngày neo là hôm qua để không có dữ liệu "tương lai"
  const cutoff = atTime(now, 7, 40)
  return startOfDay(now < cutoff ? addDays(now, -1) : now)
}

export function createSeedData(): DbState {
  const anchor = resolveAnchor()
  const day = (offset: number, hh = 7, mm = 0) => atTime(addDays(anchor, offset), hh, mm).toISOString()
  const nowIso = new Date().toISOString()
  const rand = mulberry32(20261218)

  /* ---------------- Người dùng ---------------- */
  const users: User[] = [
    {
      id: IDS.userAdmin,
      email: 'admin@agriguard.demo',
      username: 'admin',
      fullName: 'Trần Minh Quân',
      phone: '0912 000 101',
      roleCode: 'ADMIN',
      organization: 'AgriGuard AI (demo)',
      title: 'Quản trị hệ thống',
      status: 'ACTIVE',
      avatarColor: '#1D633D',
      farmIds: [IDS.farm],
      createdAt: day(-45, 9),
    },
    {
      id: IDS.userFarmer,
      email: 'farmer@agriguard.demo',
      username: 'farmer',
      fullName: 'Nguyễn Văn Hùng',
      phone: '0912 000 202',
      roleCode: 'FARMER',
      organization: 'Vườn cam Cao Phong',
      title: 'Chủ vườn',
      status: 'ACTIVE',
      avatarColor: '#C2410C',
      farmIds: [IDS.farm],
      createdAt: day(-40, 9),
    },
    {
      id: IDS.userTech,
      email: 'technician@agriguard.demo',
      username: 'technician',
      fullName: 'Lê Thị Mai',
      phone: '0912 000 303',
      roleCode: 'TECHNICIAN',
      organization: 'Tổ kỹ thuật BVTV (demo)',
      title: 'Cán bộ kỹ thuật',
      status: 'ACTIVE',
      avatarColor: '#0E7490',
      farmIds: [IDS.farm],
      createdAt: day(-40, 10),
    },
  ]
  // Chế độ mock (phát triển giao diện, bật tường minh): không lưu mật khẩu trong mã nguồn.
  // Mật khẩu rỗng = tài khoản seed chấp nhận mọi mật khẩu không rỗng — KHÔNG phải cơ chế xác thực.
  const credentials = users.map((u) => ({ userId: u.id, password: '' }))
  const nameOf = (id: string) => users.find((u) => u.id === id)?.fullName ?? ''

  /* ---------------- Vùng trồng, vườn, lô ---------------- */
  const center = { lat: 20.7045, lng: 105.3285 }
  const regions = [
    { id: IDS.region, code: 'REG-CP', name: 'Vùng trồng cam Cao Phong', province: 'Phú Thọ', center },
  ]
  const farms = [
    {
      id: IDS.farm,
      regionId: IDS.region,
      code: 'FARM-CP-001',
      name: 'Vườn cam Cao Phong',
      address: 'Xã Cao Phong, tỉnh Phú Thọ',
      province: 'Phú Thọ',
      areaHa: 2.5,
      crop: 'Cam',
      varieties: ['Cam lòng vàng', 'Cam V2'],
      ownerName: 'Nguyễn Văn Hùng',
      ownerPhone: '0912 000 202',
      status: 'ACTIVE' as const,
      location: center,
      imageRef: 'illustration:orchard',
      description:
        'Vườn cam thử nghiệm trạm bẫy dính thông minh. Hai trạm giám sát đặt tại hai lô sản xuất, chụp ảnh bẫy hằng ngày lúc 07:00 và đồng bộ qua kết nối tầm ngắn.',
      createdAt: day(-45, 9),
      updatedAt: day(-30, 9),
    },
  ]
  const plots = [
    {
      id: IDS.plotA,
      farmId: IDS.farm,
      code: 'PLOT-A',
      name: 'Lô cam A',
      areaHa: 1.5,
      variety: 'Cam lòng vàng',
      plantingYear: 2019,
      treeCount: 600,
      schematic: { x: 0.06, y: 0.12, w: 0.52, h: 0.76 },
      boundary: [
        { lat: 20.7058, lng: 105.3268 },
        { lat: 20.7058, lng: 105.3288 },
        { lat: 20.7036, lng: 105.3288 },
        { lat: 20.7036, lng: 105.3268 },
      ],
      note: 'Lô ven suối, nhiều lộc non đợt cuối năm.',
      createdAt: day(-45, 9),
      updatedAt: day(-45, 9),
    },
    {
      id: IDS.plotB,
      farmId: IDS.farm,
      code: 'PLOT-B',
      name: 'Lô cam B',
      areaHa: 1.0,
      variety: 'Cam V2',
      plantingYear: 2020,
      treeCount: 400,
      schematic: { x: 0.62, y: 0.2, w: 0.32, h: 0.62 },
      boundary: [
        { lat: 20.7055, lng: 105.329 },
        { lat: 20.7055, lng: 105.3304 },
        { lat: 20.7039, lng: 105.3304 },
        { lat: 20.7039, lng: 105.329 },
      ],
      note: 'Lô trên đồi, thoáng gió.',
      createdAt: day(-45, 9),
      updatedAt: day(-45, 9),
    },
  ]

  /* ---------------- Trạm & cấu hình ---------------- */
  const stations: Station[] = [
    {
      id: IDS.stationCP01,
      code: 'CP-01',
      name: 'Trạm giám sát 01',
      farmId: IDS.farm,
      plotId: IDS.plotA,
      deviceStatus: 'ONLINE',
      syncStatus: 'SYNCED',
      location: { lat: 20.7047, lng: 105.3278 },
      schematic: { x: 0.3, y: 0.48 },
      installedAt: day(-30, 15),
      pendingImages: 0,
      batteryPercent: 82,
      signalLabel: 'Tốt',
      note: 'Đặt giữa lô A, cao 1,8 m so với mặt đất.',
      createdAt: day(-30, 15),
      updatedAt: day(0, 7, 6),
    },
    {
      id: IDS.stationCP02,
      code: 'CP-02',
      name: 'Trạm giám sát 02',
      farmId: IDS.farm,
      plotId: IDS.plotB,
      deviceStatus: 'ONLINE',
      syncStatus: 'SYNCED',
      location: { lat: 20.7047, lng: 105.3297 },
      schematic: { x: 0.78, y: 0.5 },
      installedAt: day(-30, 16),
      pendingImages: 0,
      batteryPercent: 67,
      signalLabel: 'Trung bình',
      note: 'Đặt rìa lô B hướng đông, cao 2,0 m.',
      createdAt: day(-30, 16),
      updatedAt: day(0, 7, 22),
    },
  ]
  const stationConfigs = [
    {
      id: 'cfg_cp01',
      stationId: IDS.stationCP01,
      deviceCode: 'AGT-CAM-2611-001',
      firmwareVersion: '0.9.4-demo',
      installPosition: 'Giữa Lô A, hàng 12 – cây 08, hướng camera Bắc',
      poleHeightM: 1.8,
      captureTimes: ['07:00'],
      captureFrequency: 'DAILY' as const,
      flashEnabled: true,
      syncMethod: 'Kết nối tầm ngắn (LoRa) → Gateway vườn',
      updatedAt: day(-30, 15),
    },
    {
      id: 'cfg_cp02',
      stationId: IDS.stationCP02,
      deviceCode: 'AGT-CAM-2611-002',
      firmwareVersion: '0.9.5-demo',
      installPosition: 'Rìa đông Lô B, hàng 03 – cây 15, hướng camera Tây',
      poleHeightM: 2.0,
      captureTimes: ['07:00'],
      captureFrequency: 'DAILY' as const,
      flashEnabled: true,
      syncMethod: 'Kết nối tầm ngắn (LoRa) → Gateway vườn',
      updatedAt: day(-6, 10),
    },
  ]

  /* ---------------- Phiên bẫy, ảnh, nhận diện, bản ghi ---------------- */
  const thresholds = defaultSettings(nowIso).thresholds
  const trapSessions: TrapSession[] = []
  const images: CaptureImage[] = []
  const detections: DetectionResult[] = []
  const records: MonitoringRecord[] = []
  const alerts: Alert[] = []
  let alertSeq = 0

  for (const station of stations) {
    const plan = PLAN[station.id]
    if (!plan) continue
    const plot = plots.find((p) => p.id === station.plotId)
    const code = plan.code.replace('-', '')
    plan.sessions.forEach((sp, sIdx) => {
      const sessionId = `ts_${code.toLowerCase()}_${sp.key}`
      const isLast = sIdx === plan.sessions.length - 1
      const next = plan.sessions[sIdx + 1]
      const startedAt = day(sp.startDay, sIdx === 0 ? 15 : 16, sIdx === 0 ? 30 : 0)
      const session: TrapSession = {
        id: sessionId,
        code: `TS-${plan.code}-${toISODate(addDays(anchor, sp.startDay)).replace(/-/g, '')}`,
        stationId: station.id,
        startedAt,
        endedAt: next ? day(next.startDay, 16, 0) : undefined,
        status: isLast ? 'ACTIVE' : 'CLOSED',
        trapType: 'Bẫy dính màu vàng 20×25 cm',
        imageSeed: seedFromString(`${station.id}:${sessionId}`),
        note: sIdx === 0 ? 'Tấm bẫy đầu tiên khi lắp đặt trạm.' : 'Thay tấm bẫy định kỳ.',
      }
      trapSessions.push(session)
      if (isLast) station.currentTrapSessionId = sessionId

      const sessionAlerts: Alert[] = []
      let prevCount: number | null = null
      sp.counts.forEach((count, i) => {
        const offset = sp.startDay + 1 + i
        const dKey = toISODate(addDays(anchor, offset)).replace(/-/g, '')
        const capturedAt = day(offset, 7, 0)
        const syncMinute = station.id === IDS.stationCP01 ? 5 + Math.floor(rand() * 4) : 18 + Math.floor(rand() * 6)
        const syncedAt = day(offset, 7, syncMinute)
        const others = Math.min(12, Math.floor(i * 0.7) + (station.id === IDS.stationCP02 ? 1 : 0))
        const imageRef = makeTrapRef(session.imageSeed ?? 1, count, others)
        const imageId = `img_${code.toLowerCase()}_${dKey}`
        const detectionId = `det_${code.toLowerCase()}_${dKey}`
        const recordId = `rec_${code.toLowerCase()}_${dKey}`

        // Một vài bản ghi đã được hiệu chỉnh (mô hình nhận nhầm côn trùng khác)
        const adjusted = others > 0 && count > 0 && (offset === -16 || offset === -11 || offset === -3)
        const boxes = buildDemoBoxes(imageRef, detectionId, { falsePositive: adjusted })
        const finalCount = countBoxes(boxes)
        const verification: VerificationStatus = offset >= 0 ? 'PENDING' : adjusted ? 'ADJUSTED' : 'VERIFIED'
        const verifier = station.id === IDS.stationCP01 ? IDS.userTech : IDS.userFarmer

        images.push({
          id: imageId,
          stationId: station.id,
          trapSessionId: sessionId,
          source: 'STATION',
          imageRef,
          fileName: `${plan.code}_${dKey}_0700.jpg`,
          width: TRAP_IMAGE_WIDTH,
          height: TRAP_IMAGE_HEIGHT,
          capturedAt,
          syncedAt,
          createdAt: syncedAt,
        })
        detections.push({
          id: detectionId,
          imageId,
          stationId: station.id,
          trapSessionId: sessionId,
          modelName: DETECTION_TARGET.modelName,
          mode: 'DEMO_SEED',
          targetName: DETECTION_TARGET.name,
          scientificName: DETECTION_TARGET.scientificName,
          boxes,
          count: finalCount,
          rawCount: boxes.length,
          avgConfidence: avgConfidence(boxes),
          processingMs: 820 + Math.floor(rand() * 600),
          verification,
          verifiedBy: verification === 'PENDING' ? undefined : verifier,
          verifiedAt: verification === 'PENDING' ? undefined : day(offset, 9, 15),
          note: adjusted ? 'Loại bỏ 1 khung nhận nhầm côn trùng khác (ruồi nhỏ).' : '',
          createdAt: day(offset, 7, syncMinute + 1),
        })
        const level = evaluateAlertRule({
          count: finalCount,
          thresholds,
          minLevel: 'WATCH',
          sessionAlerts,
        })
        records.push({
          id: recordId,
          stationId: station.id,
          farmId: station.farmId,
          plotId: station.plotId,
          trapSessionId: sessionId,
          imageId,
          detectionId,
          capturedAt,
          syncedAt,
          trapCount: finalCount,
          newCount: prevCount == null ? finalCount : Math.max(0, finalCount - prevCount),
          riskLevel: level.level,
          verification,
          createdAt: syncedAt,
        })
        prevCount = finalCount

        if (level.create) {
          alertSeq += 1
          const createdAt = day(offset, 7, syncMinute + 2)
          const thresholdLabel = thresholdRangeLabel(level.level, thresholds)
          const alert: Alert = {
            id: `alt_${code.toLowerCase()}_${dKey}`,
            code: '',
            level: level.level,
            title: alertTitle(level.level, plan.code, finalCount),
            message: alertMessage(level.level, station.name, plot?.name ?? '', finalCount, thresholdLabel),
            stationId: station.id,
            farmId: station.farmId,
            plotId: station.plotId,
            trapSessionId: sessionId,
            recordId,
            detectionId,
            pestCount: finalCount,
            thresholdLabel,
            status: 'NEW',
            createdAt,
            updatedAt: createdAt,
            attachments: [],
            history: [
              {
                id: `${alertSeq}_h0`,
                at: createdAt,
                action: 'CREATED',
                toStatus: 'NEW',
                message: 'Hệ thống tạo cảnh báo tự động từ kết quả nhận diện ảnh bẫy.',
              },
            ],
            journalIds: [],
          }
          sessionAlerts.push(alert)
          alerts.push(alert)
        }
      })
    })
  }

  // Thông tin chụp/đồng bộ gần nhất của trạm
  for (const s of stations) {
    const last = records.filter((r) => r.stationId === s.id).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0]
    if (last) {
      s.lastCaptureAt = last.capturedAt
      s.lastSyncAt = last.syncedAt
    }
  }

  /* ---------------- Trạng thái xử lý cảnh báo ---------------- */
  alerts.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  alerts.forEach((a, i) => {
    a.code = `CB-${anchor.getFullYear()}-${(i + 1).toString().padStart(4, '0')}`
  })
  const progress = (a: Alert, steps: { status: Alert['status']; hours: number; by: string; note: string }[]) => {
    let prev = a.status
    for (const st of steps) {
      const at = new Date(new Date(a.createdAt).getTime() + st.hours * 3_600_000).toISOString()
      const entry: AlertHistoryEntry = {
        id: `${a.id}_h${a.history.length}`,
        at,
        byUserId: st.by,
        action: st.status === 'ACKNOWLEDGED' ? 'ACKNOWLEDGED' : 'STATUS_CHANGED',
        fromStatus: prev,
        toStatus: st.status,
        message: st.note,
      }
      a.history.push(entry)
      a.status = st.status
      a.updatedAt = at
      prev = st.status
      if (st.status === 'RESOLVED') {
        a.resolvedAt = at
        a.resolutionNote = st.note
      }
    }
  }
  const latestOf = (stationId: string) =>
    alerts.filter((a) => a.stationId === stationId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const cp01Alerts = latestOf(IDS.stationCP01)
  const newestCritical = cp01Alerts[0]
  const inProgressWarning = cp01Alerts[1]
  for (const a of alerts) {
    if (a === newestCritical) continue
    if (a === inProgressWarning) {
      a.assigneeId = IDS.userTech
      a.history.push({
        id: `${a.id}_ha`,
        at: new Date(new Date(a.createdAt).getTime() + 0.5 * 3_600_000).toISOString(),
        byUserId: IDS.userFarmer,
        action: 'ASSIGNED',
        message: `Giao cho ${nameOf(IDS.userTech)} kiểm tra thực địa.`,
      })
      progress(a, [
        { status: 'ACKNOWLEDGED', hours: 0.6, by: IDS.userTech, note: 'Đã tiếp nhận cảnh báo.' },
        {
          status: 'IN_PROGRESS',
          hours: 3,
          by: IDS.userTech,
          note: 'Đang kiểm tra lộc non quanh trạm CP-01, chờ số liệu các ngày tiếp theo.',
        },
      ])
      continue
    }
    a.assigneeId = a.level === 'WATCH' ? IDS.userFarmer : IDS.userTech
    progress(a, [
      { status: 'ACKNOWLEDGED', hours: 1, by: a.assigneeId, note: 'Đã tiếp nhận cảnh báo.' },
      { status: 'IN_PROGRESS', hours: 2.5, by: a.assigneeId, note: 'Đã ra vườn kiểm tra thực địa.' },
      {
        status: 'RESOLVED',
        hours: 8 + Math.floor(rand() * 20),
        by: a.assigneeId,
        note:
          a.level === 'WATCH'
            ? 'Kiểm tra thực địa: mật độ rầy trên lộc non thấp, tiếp tục theo dõi.'
            : 'Đã xác minh thực địa, ghi nhật ký và thực hiện biện pháp theo hướng dẫn của cán bộ BVTV.',
      },
    ])
  }

  /* ---------------- Nhật ký canh tác (25) ---------------- */
  const journals: FarmJournal[] = []
  const alertAt = (stationId: string, offset: number) =>
    alerts.find((a) => a.stationId === stationId && toISODate(new Date(a.createdAt)) === toISODate(addDays(anchor, offset)))
  const sessionFor = (stationId: string, key: string) => `ts_${stationId === IDS.stationCP01 ? 'cp01' : 'cp02'}_${key}`
  type J = {
    offset: number
    hh: number
    type: JournalType
    title: string
    content: string
    plotId?: string
    stationId?: string
    by: string
    alertOf?: [string, number]
    outcome?: FarmJournal['outcome']
    resultNote?: string
    trapSessionKey?: string
  }
  const J_LIST: J[] = [
    {
      offset: -30, hh: 15, type: 'DEVICE_INSTALLATION', title: 'Lắp đặt trạm giám sát CP-01 tại Lô A',
      content: 'Lắp cọc trạm cao 1,8 m, gắn tấm bẫy dính vàng, camera và đèn chớp. Kiểm tra chụp thử và kết nối gateway.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, resultNote: 'Trạm hoạt động bình thường, ảnh chụp thử rõ nét.', trapSessionKey: '1',
    },
    {
      offset: -30, hh: 16, type: 'DEVICE_INSTALLATION', title: 'Lắp đặt trạm giám sát CP-02 tại Lô B',
      content: 'Lắp cọc trạm cao 2,0 m ở rìa đông Lô B, cấu hình lịch chụp 07:00 hằng ngày.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userTech, resultNote: 'Hoàn tất lắp đặt.', trapSessionKey: '1',
    },
    {
      offset: -29, hh: 8, type: 'FIELD_INSPECTION', title: 'Kiểm tra vườn đầu kỳ giám sát',
      content: 'Đi kiểm tra toàn vườn, ghi nhận cây đang ra lộc non rải rác ở Lô A. Chưa thấy triệu chứng vàng lá gân xanh.',
      by: IDS.userFarmer, resultNote: 'Vườn sinh trưởng tốt.',
    },
    {
      offset: -25, hh: 9, type: 'PEST_INSPECTION', title: 'Kiểm tra lộc non quanh trạm CP-01',
      content: 'Kiểm tra 20 chồi lộc non quanh trạm CP-01 theo cảnh báo mức Cần theo dõi.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userFarmer, alertOf: [IDS.stationCP01, -25], resultNote: 'Phát hiện rầy trưởng thành trên 2/20 chồi.',
    },
    {
      offset: -22, hh: 9, type: 'PEST_INSPECTION', title: 'Kiểm tra dịch hại Lô B',
      content: 'Kiểm tra lộc non và mặt dưới lá quanh trạm CP-02.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userFarmer, alertOf: [IDS.stationCP02, -22], resultNote: 'Mật độ thấp, chưa phát hiện trứng.',
    },
    {
      offset: -22, hh: 10, type: 'PEST_INSPECTION', title: 'Xác minh thực địa cảnh báo tại CP-01',
      content: 'Xác minh cảnh báo mức Cảnh báo tại CP-01. Kiểm tra 30 chồi, đối chiếu ảnh bẫy với quan sát thực tế.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, alertOf: [IDS.stationCP01, -22], outcome: 'FOLLOW_UP', resultNote: 'Rầy trên 5/30 chồi, đề nghị theo dõi sát.',
    },
    {
      offset: -21, hh: 14, type: 'PEST_CONTROL', title: 'Cắt tỉa lộc non bị hại, vệ sinh vườn Lô A',
      content: 'Cắt tỉa các chồi lộc non có rầy bám, thu gom tàn dư ra khỏi vườn.',
      plotId: IDS.plotA, by: IDS.userFarmer, resultNote: 'Hoàn thành cắt tỉa khoảng 40 cây.',
    },
    {
      offset: -20, hh: 8, type: 'PESTICIDE_RECORD', title: 'Ghi nhận phòng trừ theo hướng dẫn của cán bộ BVTV',
      content: 'Chủ vườn ghi nhận đã thực hiện phòng trừ tại Lô A theo phiếu hướng dẫn của cán bộ BVTV địa phương. Tên sản phẩm, liều lượng và thời gian cách ly ghi theo phiếu hướng dẫn kèm theo.',
      plotId: IDS.plotA, by: IDS.userFarmer, alertOf: [IDS.stationCP01, -20], resultNote: 'Đã lưu phiếu hướng dẫn tại hồ sơ vườn.',
    },
    {
      offset: -20, hh: 16, type: 'TRAP_REPLACEMENT', title: 'Thay tấm bẫy dính tại CP-01',
      content: 'Tấm bẫy cũ đã bám nhiều côn trùng và bụi. Thay tấm bẫy mới, bắt đầu phiên bẫy mới.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, resultNote: 'Đã thay bẫy, tạo phiên bẫy mới.', trapSessionKey: '2',
    },
    {
      offset: -18, hh: 16, type: 'TRAP_REPLACEMENT', title: 'Thay tấm bẫy dính tại CP-02',
      content: 'Thay tấm bẫy định kỳ tại CP-02.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userTech, resultNote: 'Đã thay bẫy, tạo phiên bẫy mới.', trapSessionKey: '2',
    },
    {
      offset: -17, hh: 8, type: 'FIELD_INSPECTION', title: 'Kiểm tra sinh trưởng sau cắt tỉa',
      content: 'Kiểm tra Lô A sau cắt tỉa: lộc mới ra đều, chưa có triệu chứng bất thường.',
      plotId: IDS.plotA, by: IDS.userFarmer, resultNote: 'Bình thường.',
    },
    {
      offset: -15, hh: 9, type: 'PEST_INSPECTION', title: 'Theo dõi mật độ rầy Lô A',
      content: 'Kiểm tra theo cảnh báo mức Cần theo dõi tại CP-01.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userFarmer, alertOf: [IDS.stationCP01, -15], resultNote: 'Mật độ thấp trên lộc non.',
    },
    {
      offset: -13, hh: 10, type: 'PEST_INSPECTION', title: 'Xác minh cảnh báo CP-01 (mức Cảnh báo)',
      content: 'Đối chiếu ảnh bẫy và kiểm tra 30 chồi quanh trạm.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, alertOf: [IDS.stationCP01, -13], outcome: 'FOLLOW_UP', resultNote: 'Rầy xuất hiện trên 6/30 chồi.',
    },
    {
      offset: -12, hh: 9, type: 'PEST_INSPECTION', title: 'Kiểm tra lộc non Lô B',
      content: 'Kiểm tra theo cảnh báo mức Cần theo dõi tại CP-02.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userFarmer, alertOf: [IDS.stationCP02, -12], resultNote: 'Chưa phát hiện rầy non.',
    },
    {
      offset: -11, hh: 15, type: 'DEVICE_MAINTENANCE', title: 'Vệ sinh ống kính camera CP-02',
      content: 'Lau ống kính, kiểm tra đèn chớp và góc chụp.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userTech, resultNote: 'Ảnh chụp rõ hơn sau vệ sinh.',
    },
    {
      offset: -10, hh: 14, type: 'PEST_CONTROL', title: 'Biện pháp canh tác giảm lộc non không đồng loạt',
      content: 'Tỉa bỏ lộc non lẻ tẻ, điều chỉnh tưới để cây ra lộc tập trung theo hướng dẫn kỹ thuật.',
      plotId: IDS.plotA, by: IDS.userFarmer, alertOf: [IDS.stationCP01, -10], resultNote: 'Hoàn thành tại Lô A.',
    },
    {
      offset: -9, hh: 9, type: 'PEST_INSPECTION', title: 'Xác minh cảnh báo CP-02',
      content: 'Kiểm tra thực địa theo cảnh báo mức Cảnh báo tại CP-02.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userTech, alertOf: [IDS.stationCP02, -9], resultNote: 'Rầy trên 3/30 chồi, đã báo chủ vườn.',
    },
    {
      offset: -9, hh: 15, type: 'PESTICIDE_RECORD', title: 'Ghi nhận phòng trừ Lô A',
      content: 'Ghi nhận hoạt động phòng trừ tại Lô A do chủ vườn thực hiện theo khuyến cáo của cơ quan BVTV địa phương. Thông tin sản phẩm và liều lượng ghi theo nhãn và phiếu hướng dẫn.',
      plotId: IDS.plotA, by: IDS.userFarmer, resultNote: 'Đã lưu hồ sơ.',
    },
    {
      offset: -7, hh: 16, type: 'TRAP_REPLACEMENT', title: 'Thay tấm bẫy dính tại CP-01',
      content: 'Thay tấm bẫy định kỳ, bắt đầu phiên bẫy mới.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, resultNote: 'Đã thay bẫy.', trapSessionKey: '3',
    },
    {
      offset: -7, hh: 16, type: 'TRAP_REPLACEMENT', title: 'Thay tấm bẫy dính tại CP-02',
      content: 'Thay tấm bẫy định kỳ, bắt đầu phiên bẫy mới.',
      plotId: IDS.plotB, stationId: IDS.stationCP02, by: IDS.userTech, resultNote: 'Đã thay bẫy.', trapSessionKey: '3',
    },
    {
      offset: -5, hh: 8, type: 'FIELD_INSPECTION', title: 'Kiểm tra vườn định kỳ tuần',
      content: 'Kiểm tra tổng thể vườn, tình trạng tưới và sinh trưởng. Lô A bắt đầu đợt lộc mới.',
      by: IDS.userFarmer, resultNote: 'Cần theo dõi lộc mới Lô A.', outcome: 'FOLLOW_UP',
    },
    {
      offset: -4, hh: 9, type: 'PEST_INSPECTION', title: 'Kiểm tra theo cảnh báo CP-01',
      content: 'Kiểm tra 20 chồi lộc non quanh trạm CP-01.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userFarmer, alertOf: [IDS.stationCP01, -4], resultNote: 'Rầy trưởng thành trên 2/20 chồi.',
    },
    {
      offset: -3, hh: 15, type: 'DEVICE_MAINTENANCE', title: 'Kiểm tra pin và tấm pin mặt trời CP-01',
      content: 'Đo điện áp pin, vệ sinh tấm pin mặt trời.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, resultNote: 'Pin hoạt động tốt (82%).',
    },
    {
      offset: -2, hh: 10, type: 'PEST_INSPECTION', title: 'Xác minh thực địa cảnh báo CP-01',
      content: 'Đang theo dõi mật độ rầy tăng tại Lô A. Kiểm tra 30 chồi quanh trạm.',
      plotId: IDS.plotA, stationId: IDS.stationCP01, by: IDS.userTech, alertOf: [IDS.stationCP01, -2], outcome: 'FOLLOW_UP', resultNote: 'Rầy trên 7/30 chồi, tiếp tục theo dõi.',
    },
    {
      offset: -1, hh: 17, type: 'OTHER', title: 'Ghi chú thời tiết',
      content: 'Dự báo có mưa nhỏ 2 ngày tới. Kiểm tra độ bám dính của tấm bẫy sau mưa.',
      by: IDS.userFarmer, resultNote: '',
    },
  ]
  J_LIST.forEach((j, i) => {
    const alert = j.alertOf ? alertAt(j.alertOf[0], j.alertOf[1]) : undefined
    const id = `jr_${(i + 1).toString().padStart(3, '0')}`
    const performedAt = day(j.offset, j.hh)
    journals.push({
      id,
      code: `NK-${(i + 1).toString().padStart(4, '0')}`,
      title: j.title,
      type: j.type,
      farmId: IDS.farm,
      plotId: j.plotId,
      stationId: j.stationId,
      performedAt,
      performedBy: nameOf(j.by),
      createdBy: j.by,
      content: j.content,
      attachments: [],
      alertId: alert?.id,
      outcome: j.outcome ?? 'COMPLETED',
      resultNote: j.resultNote ?? '',
      trapSessionId: j.trapSessionKey && j.stationId ? sessionFor(j.stationId, j.trapSessionKey) : undefined,
      createdAt: performedAt,
      updatedAt: performedAt,
    })
    if (alert) {
      alert.journalIds.push(id)
      alert.history.push({
        id: `${alert.id}_j${i}`,
        at: performedAt,
        byUserId: j.by,
        action: 'JOURNAL_LINKED',
        message: `Liên kết nhật ký "${j.title}".`,
      })
      alert.history.sort((a, b) => a.at.localeCompare(b.at))
    }
    if (j.type === 'TRAP_REPLACEMENT' || j.type === 'DEVICE_INSTALLATION') {
      const ts = trapSessions.find((t) => t.id === journals[journals.length - 1]?.trapSessionId)
      if (ts) ts.journalId = id
    }
  })

  /* ---------------- Bảo trì (6) ---------------- */
  const maintenance: MaintenanceRecord[] = [
    { id: 'mt_001', stationId: IDS.stationCP01, type: 'INSTALLATION', title: 'Lắp đặt và chạy thử trạm', description: 'Lắp cọc, camera, đèn chớp, tấm pin; chạy thử chụp ảnh và đồng bộ.', performedAt: day(-30, 15), performedBy: nameOf(IDS.userTech), result: 'OK', createdAt: day(-30, 17) },
    { id: 'mt_002', stationId: IDS.stationCP02, type: 'INSTALLATION', title: 'Lắp đặt và chạy thử trạm', description: 'Lắp đặt tại rìa đông Lô B, kiểm tra góc chụp.', performedAt: day(-30, 16), performedBy: nameOf(IDS.userTech), result: 'OK', createdAt: day(-30, 17) },
    { id: 'mt_003', stationId: IDS.stationCP01, type: 'CAMERA_CLEANING', title: 'Vệ sinh ống kính camera', description: 'Lau ống kính bị bám sương, kiểm tra nét ảnh.', performedAt: day(-16, 15), performedBy: nameOf(IDS.userTech), result: 'OK', createdAt: day(-16, 15, 30) },
    { id: 'mt_004', stationId: IDS.stationCP02, type: 'CAMERA_CLEANING', title: 'Vệ sinh ống kính camera', description: 'Vệ sinh ống kính, chỉnh lại đèn chớp.', performedAt: day(-11, 15), performedBy: nameOf(IDS.userTech), result: 'OK', createdAt: day(-11, 15, 30) },
    { id: 'mt_005', stationId: IDS.stationCP02, type: 'FIRMWARE', title: 'Cập nhật firmware 0.9.5-demo', description: 'Cập nhật firmware cải thiện ổn định đồng bộ tầm ngắn.', performedAt: day(-6, 10), performedBy: nameOf(IDS.userTech), result: 'OK', createdAt: day(-6, 10, 30) },
    { id: 'mt_006', stationId: IDS.stationCP01, type: 'BATTERY', title: 'Kiểm tra pin và tấm pin mặt trời', description: 'Đo điện áp, vệ sinh tấm pin. Pin còn 82%.', performedAt: day(-3, 15), performedBy: nameOf(IDS.userTech), result: 'NEEDS_FOLLOW_UP', createdAt: day(-3, 15, 30) },
  ]

  /* ---------------- Hoạt động gần đây ---------------- */
  const activities: Activity[] = []
  const stCode = (id: string) => stations.find((s) => s.id === id)?.code ?? ''
  for (const r of records) {
    const diff = Math.round((startOfDay(anchor).getTime() - startOfDay(new Date(r.capturedAt)).getTime()) / 86_400_000)
    if (diff > 6) continue
    activities.push({
      id: `act_sync_${r.id}`,
      kind: 'SYNC',
      title: `Đồng bộ dữ liệu trạm ${stCode(r.stationId)}`,
      description: `Đã nhận 1 ảnh bẫy chụp lúc ${new Date(r.capturedAt).getHours().toString().padStart(2, '0')}:00 qua gateway vườn.`,
      stationId: r.stationId,
      farmId: r.farmId,
      link: `/stations/${r.stationId}`,
      actorName: 'Hệ thống',
      createdAt: r.syncedAt ?? r.capturedAt,
    })
    activities.push({
      id: `act_det_${r.id}`,
      kind: 'DETECTION',
      title: `Hoàn thành nhận diện AI — ${stCode(r.stationId)}`,
      description: `Phát hiện ${r.trapCount} rầy chổng cánh trên tấm bẫy hiện tại.`,
      stationId: r.stationId,
      farmId: r.farmId,
      link: `/stations/${r.stationId}?tab=detections`,
      actorName: 'YOLO Demo',
      createdAt: new Date(new Date(r.syncedAt ?? r.capturedAt).getTime() + 60_000).toISOString(),
    })
  }
  for (const a of alerts) {
    activities.push({
      id: `act_alert_${a.id}`,
      kind: 'ALERT',
      title: `Phát sinh cảnh báo ${a.code}`,
      description: a.title,
      stationId: a.stationId,
      farmId: a.farmId,
      link: `/alerts/${a.id}`,
      actorName: 'Hệ thống',
      createdAt: a.createdAt,
    })
  }
  for (const j of journals) {
    activities.push({
      id: `act_jr_${j.id}`,
      kind: j.type === 'TRAP_REPLACEMENT' ? 'TRAP_REPLACEMENT' : j.type === 'DEVICE_MAINTENANCE' ? 'MAINTENANCE' : 'JOURNAL',
      title: j.type === 'TRAP_REPLACEMENT' ? `Thay bẫy tại ${stCode(j.stationId ?? '')}` : `Cập nhật nhật ký: ${j.title}`,
      description: j.resultNote || j.content,
      stationId: j.stationId,
      farmId: j.farmId,
      link: `/journals?id=${j.id}`,
      actorName: j.performedBy,
      createdAt: j.performedAt,
    })
  }
  activities.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  /* ---------------- Thông báo ---------------- */
  const notifications: Notification[] = alerts
    .filter((a) => a.status !== 'RESOLVED')
    .map((a) => ({
      id: `ntf_${a.id}`,
      kind: 'ALERT' as const,
      level: a.level,
      title: a.code + ' — ' + (a.level === 'CRITICAL' ? 'Cảnh báo cao' : 'Cảnh báo'),
      message: a.title,
      link: `/alerts/${a.id}`,
      read: a.status !== 'NEW',
      createdAt: a.createdAt,
    }))
  notifications.push(
    {
      id: 'ntf_sync_today',
      kind: 'SYNC',
      title: 'Đồng bộ dữ liệu sáng nay',
      message: '2/2 trạm đã đồng bộ ảnh bẫy chụp lúc 07:00.',
      link: '/stations',
      read: false,
      createdAt: day(0, 7, 30),
    },
    {
      id: 'ntf_pending_verify',
      kind: 'DETECTION',
      title: 'Kết quả AI chờ xác minh',
      message: 'Có 2 kết quả nhận diện mới cần cán bộ kỹ thuật xác minh.',
      link: '/monitoring?verification=PENDING',
      read: false,
      createdAt: day(0, 7, 35),
    },
    {
      id: 'ntf_trap_due',
      kind: 'SYSTEM',
      title: 'Nhắc lịch thay bẫy',
      message: 'Tấm bẫy tại CP-01 và CP-02 đã sử dụng 7 ngày. Lịch thay bẫy định kỳ: 10 ngày.',
      link: '/journals',
      read: true,
      createdAt: day(-1, 18),
    },
  )
  notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  /* ---------------- Báo cáo đã tạo ---------------- */
  const reports = [
    {
      id: 'rpt_001',
      code: 'BC-0001',
      title: 'Báo cáo giám sát dịch hại — 2 tuần đầu',
      params: {
        type: 'PEST_MONITORING' as const,
        farmId: IDS.farm,
        from: toISODate(addDays(anchor, -29)),
        to: toISODate(addDays(anchor, -16)),
      },
      createdBy: IDS.userTech,
      createdAt: day(-15, 17),
    },
    {
      id: 'rpt_002',
      code: 'BC-0002',
      title: 'Báo cáo cảnh báo tuần',
      params: {
        type: 'ALERTS' as const,
        farmId: IDS.farm,
        from: toISODate(addDays(anchor, -13)),
        to: toISODate(addDays(anchor, -7)),
      },
      createdBy: IDS.userFarmer,
      createdAt: day(-6, 18),
    },
  ]

  return {
    version: DB_VERSION,
    seededAt: nowIso,
    anchorDate: toISODate(anchor),
    roles: DEFAULT_ROLES.map((r) => ({ ...r, permissions: [...r.permissions] })),
    users,
    credentials,
    regions,
    farms,
    plots,
    stations,
    stationConfigs,
    trapSessions,
    images,
    detections,
    records,
    alerts,
    journals,
    maintenance,
    reports,
    notifications,
    activities,
    settings: defaultSettings(nowIso),
    passwordResets: [],
    counters: {
      alert: alerts.length,
      journal: journals.length,
      report: reports.length,
      farm: 1,
      station: 2,
      upload: 0,
    },
  }
}
