#!/usr/bin/env node
/**
 * BE-09 — Kiểm thử hợp đồng API (bổ sung cho kiểm thử trình duyệt).
 *
 * Gọi CHÍNH XÁC các đường dẫn/method/payload mà adapter `src/services/api/index.ts` dùng, cho những
 * phương thức chưa được kịch bản trình duyệt bao phủ (CRUD vườn/lô/trạm, cấu hình, bảo trì, kết thúc
 * phiên bẫy, hủy nháp nhận diện, sửa/xóa nhật ký + ảnh, xem/xóa báo cáo, cài đặt, thông báo...).
 *
 * CHỈ chạy trên stack kiểm thử cô lập (APP_ENV=test). Không in mật khẩu/token. Kết quả ghi vào
 * artifacts/be09/api-contract-smoke.json (chỉ method, đường dẫn, status, mã lỗi, X-Request-ID).
 *
 *   AGRIGUARD_E2E_ENV_FILE=../bc15102_be/.env.test E2E_API_BASE=http://127.0.0.1:18100/api/v1 \
 *     node e2e/be09-api-contract.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const envFile = process.env.AGRIGUARD_E2E_ENV_FILE
if (!envFile || !fs.existsSync(envFile)) throw new Error('Thiếu AGRIGUARD_E2E_ENV_FILE (file .env.test của backend).')
const envVals = Object.fromEntries(
  fs
    .readFileSync(envFile, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]
    }),
)
if (envVals.APP_ENV !== 'test') throw new Error('Từ chối chạy: file env không phải môi trường test.')

const API = process.env.E2E_API_BASE ?? 'http://127.0.0.1:18100/api/v1'
const SAMPLE_DIR = process.env.E2E_SAMPLE_DIR ?? path.resolve('../bc15102_be/datasets/test/images')
const OUT_DIR = process.env.E2E_OUT_DIR ?? path.resolve('artifacts/be09')
const ACCOUNTS = {
  admin: ['admin@agriguard.demo', envVals.DEMO_ADMIN_PASSWORD],
  technician: ['technician@agriguard.demo', envVals.DEMO_TECHNICIAN_PASSWORD],
  farmer: ['farmer@agriguard.demo', envVals.DEMO_FARMER_PASSWORD],
}

const log = []
const checks = []
const tokens = {}

function template(p) {
  return p.split('?')[0].replace(/\/\d+(?=\/|$)/g, '/{id}')
}

async function call(role, method, p, { body, form, expect = [200], label } = {}) {
  const headers = {}
  if (tokens[role]) headers.Authorization = `Bearer ${tokens[role]}`
  let payload
  if (form) payload = form
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(API + p, { method, headers, body: payload })
  const text = res.status === 204 ? '' : await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  const entry = {
    role,
    method,
    path: template(p),
    status: res.status,
    requestId: res.headers.get('x-request-id'),
    errorCode: json?.error?.code ?? null,
  }
  log.push(entry)
  const ok = expect.includes(res.status)
  checks.push({ label: label ?? `${method} ${template(p)}`, role, expected: expect, ...entry, result: ok ? 'PASS' : 'FAIL' })
  if (!ok) console.log(`FAIL ${method} ${p} -> ${res.status} ${entry.errorCode ?? ''}`)
  return json
}

function imageForm(fileName, extra = {}) {
  const buf = fs.readFileSync(path.join(SAMPLE_DIR, fileName))
  const fd = new FormData()
  fd.append('file', new Blob([buf], { type: 'image/jpeg' }), fileName)
  for (const [k, v] of Object.entries(extra)) fd.append(k, v)
  return fd
}

const stamp = Date.now().toString().slice(-6)

// AUTH-01 cho 3 vai trò (thông tin đăng nhập đọc từ env test lúc chạy, không in ra)
for (const [role, [email, password]] of Object.entries(ACCOUNTS)) {
  const s = await call(role, 'POST', '/auth/login', { body: { identifier: email, password, remember: false }, label: 'AUTH-01 login' })
  tokens[role] = s?.accessToken
}

// USR / ROLE
const users = await call('admin', 'GET', '/users', { label: 'USR-01 list' })
await call('admin', 'GET', `/users/${users[0].id}`, { label: 'USR-02 get' })
await call('admin', 'GET', '/roles', { label: 'ROLE-01 list' })

// FARM CRUD
const regions = await call('admin', 'GET', '/regions', { label: 'FARM regions' })
const farm = await call('admin', 'POST', '/farms', {
  expect: [201],
  label: 'FARM create',
  body: { code: `BE09-${stamp}`, name: `Vườn kiểm thử BE09 ${stamp}`, areaHa: 1.2, lat: 10.25, lng: 105.97, regionId: regions[0]?.id ?? null, status: 'ACTIVE', varieties: [] },
})
await call('admin', 'GET', `/farms/${farm.id}`, { label: 'FARM get' })
await call('admin', 'PUT', `/farms/${farm.id}`, {
  label: 'FARM update',
  body: { code: farm.code, name: `${farm.name} (sửa)`, areaHa: 1.3, lat: 10.25, lng: 105.97, status: 'ACTIVE', varieties: [] },
})
await call('admin', 'PATCH', `/farms/${farm.id}/image`, { label: 'FARM updateImage', body: { imageRef: 'illustration:orchard-1' } })
await call('technician', 'POST', '/farms', { expect: [403], label: 'FARM create (technician → 403)', body: { code: 'X', name: 'X', areaHa: 1, lat: 10, lng: 105 } })

// PLOT CRUD
const plot = await call('admin', 'POST', '/plots', {
  expect: [201],
  label: 'PLOT create',
  body: { farmId: farm.id, code: `L-${stamp}`, name: `Lô kiểm thử ${stamp}`, areaHa: 0.5, plantingYear: 2020 },
})
await call('admin', 'GET', `/plots?farmId=${farm.id}`, { label: 'PLOT list' })
await call('admin', 'GET', `/plots/${plot.id}`, { label: 'PLOT get' })
await call('admin', 'PUT', `/plots/${plot.id}`, {
  label: 'PLOT update',
  body: { farmId: farm.id, code: plot.code, name: `${plot.name} (sửa)`, areaHa: 0.6, plantingYear: 2020 },
})

// STATION CRUD + cấu hình + phiên bẫy + bảo trì
const station = await call('admin', 'POST', '/stations', {
  expect: [201],
  label: 'STA create (OFFLINE)',
  body: { code: `T-${stamp}`, name: `Trạm kiểm thử ${stamp}`, farmId: farm.id, plotId: plot.id, deviceStatus: 'OFFLINE', lat: 10.25, lng: 105.97 },
})
await call('admin', 'POST', '/stations', {
  expect: [422],
  label: 'STA create ONLINE (→ 422, không đặt thủ công)',
  body: { code: `T2-${stamp}`, name: 'x', farmId: farm.id, plotId: plot.id, deviceStatus: 'ONLINE', lat: 10.25, lng: 105.97 },
})
await call('admin', 'GET', `/stations/${station.id}`, { label: 'STA get' })
await call('admin', 'PUT', `/stations/${station.id}`, {
  label: 'STA update',
  body: { code: station.code, name: `${station.name} (sửa)`, farmId: farm.id, plotId: plot.id, deviceStatus: 'MAINTENANCE', lat: 10.25, lng: 105.97 },
})
const cfg = await call('technician', 'GET', `/stations/${station.id}/configuration`, { label: 'STA-06 getConfiguration' })
await call('technician', 'PUT', `/stations/${station.id}/configuration`, {
  label: 'STA-07 updateConfiguration',
  body: { ...cfg, firmwareVersion: null, poleHeightM: null, captureTimes: ['06:00', '18:00'], captureFrequency: cfg.captureFrequency, flashEnabled: true },
})
await call('admin', 'GET', `/stations/${station.id}/images?limit=200`, { label: 'STA-09 listImages' })
const sessionsBefore = await call('admin', 'GET', `/stations/${station.id}/trap-sessions`, { label: 'STA-10 listTrapSessions' })
const newSession = await call('technician', 'POST', `/stations/${station.id}/trap-sessions`, { expect: [201], label: 'TRAP-01 replaceTrap', body: {} })
await call('technician', 'POST', `/trap-sessions/${newSession.id}/close`, { label: 'TRAP-02 closeTrapSession', body: {} })
await call('technician', 'POST', `/trap-sessions/${newSession.id}/close`, { expect: [409, 422], label: 'TRAP-02 close lần 2 (→ từ chối)', body: {} })
await call('admin', 'GET', `/stations/${station.id}/trap-sessions`, { label: 'STA-10 listTrapSessions (sau)' })
const mt = await call('technician', 'POST', `/stations/${station.id}/maintenance`, {
  expect: [201],
  label: 'MNT addMaintenance',
  body: { stationId: station.id, type: 'CAMERA_CLEANING', title: 'Vệ sinh camera (kiểm thử)', performedAt: new Date().toISOString(), performedBy: 'Kỹ thuật viên', result: 'OK' },
})
await call('technician', 'GET', `/stations/${station.id}/maintenance`, { label: 'MNT listMaintenance' })
await call('farmer', 'DELETE', `/maintenance/${mt.id}`, { expect: [403], label: 'MNT remove (farmer → 403)' })
await call('technician', 'DELETE', `/maintenance/${mt.id}`, { expect: [204], label: 'MNT removeMaintenance' })

// DETECTION: phân tích thật trên trạm mới rồi hủy nháp (DET-04)
await call('technician', 'POST', `/stations/${station.id}/trap-sessions`, { expect: [201], label: 'TRAP-01 (mở phiên để phân tích)', body: {} })
const samples = await call('technician', 'GET', '/detections/samples', { label: 'DET-01 listSamples' })
const sample = samples[samples.length - 1]
const det = await call('technician', 'POST', '/detections/analyze', {
  expect: [201, 200],
  label: 'DET-02 analyze (sampleId)',
  form: (() => {
    const fd = new FormData()
    fd.append('stationId', station.id)
    fd.append('sampleId', sample.key ?? sample.id)
    fd.append('source', 'SAMPLE')
    return fd
  })(),
})
const detId = det?.detection?.id ?? det?.id
await call('technician', 'GET', `/detections/${detId}`, { label: 'DET-06 get' })
await call('technician', 'GET', `/detections?verification=PENDING&stationId=${station.id}`, { label: 'DET-05 list PENDING' })
await call('technician', 'DELETE', `/detections/${detId}`, { expect: [204], label: 'DET-04 discard' })
await call('technician', 'GET', `/detections/${detId}`, { expect: [404], label: 'DET-06 get sau khi hủy (→ 404)' })
await call('technician', 'POST', '/detections/analyze', {
  expect: [415, 422, 400],
  label: 'DET-02 tệp không phải ảnh (→ từ chối)',
  form: (() => {
    const fd = new FormData()
    fd.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'a.txt')
    fd.append('stationId', station.id)
    fd.append('source', 'UPLOAD')
    return fd
  })(),
})

// JOURNAL: tạo → ảnh → sửa → xóa ảnh → xóa
const journal = await call('farmer', 'POST', '/journals', {
  expect: [201],
  label: 'JRN-03 create',
  body: { title: 'Kiểm tra vườn (kiểm thử)', type: 'FIELD_INSPECTION', farmId: farm.id, plotId: plot.id, stationId: null, performedAt: new Date().toISOString(), performedBy: 'Nông dân', outcome: 'COMPLETED', content: 'Kiểm thử hợp đồng', attachments: [] },
})
const att = await call('farmer', 'POST', `/journals/${journal.id}/attachments`, { expect: [201], label: 'JRN-06 addAttachment', form: imageForm('V1 B01 20260906 05.jpg') })
await call('farmer', 'GET', `/journals/${journal.id}`, { label: 'JRN-02 get' })
await call('farmer', 'PUT', `/journals/${journal.id}`, {
  label: 'JRN-04 update',
  body: { title: 'Kiểm tra vườn (đã sửa)', type: 'FIELD_INSPECTION', farmId: farm.id, plotId: plot.id, stationId: null, performedAt: journal.performedAt, performedBy: 'Nông dân', outcome: 'COMPLETED', content: 'Sửa', attachments: [] },
})
await call('farmer', 'DELETE', `/journals/${journal.id}/attachments/${att.id}`, { expect: [204], label: 'JRN-07 removeAttachment' })
await call('technician', 'DELETE', `/journals/${journal.id}`, { expect: [403], label: 'JRN-05 remove (technician → 403)' })
await call('farmer', 'DELETE', `/journals/${journal.id}`, { expect: [204], label: 'JRN-05 remove' })

// ALERT: danh sách có bộ lọc + chuyển trạng thái sai thứ tự (nếu có cảnh báo)
await call('admin', 'GET', '/alerts?status=NEW&level=CRITICAL', { label: 'ALT-01 list (filter)' })

// REPORT: tạo → xem lại → tải → xóa
const today = new Date().toISOString().slice(0, 10)
const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10)
const rep = await call('admin', 'POST', '/reports', { expect: [201], label: 'RPT-02 generate', body: { type: 'OVERVIEW', from, to: today, farmId: farm.id } })
const repId = rep?.report?.id ?? rep?.id
await call('admin', 'GET', `/reports/${repId}`, { label: 'RPT-04 getData' })
await call('admin', 'GET', `/reports/${repId}/download`, { label: 'RPT-06 download' })
await call('admin', 'DELETE', `/reports/${repId}`, { expect: [204], label: 'RPT-05 remove' })

// SETTINGS: gửi lại đúng giá trị hiện có (không thay đổi ngưỡng thực tế)
const settings = await call('admin', 'GET', '/settings', { label: 'SET-01 get' })
await call('admin', 'PUT', '/settings/thresholds', { label: 'SET-02 updateThresholds (giữ nguyên)', body: { thresholds: settings.thresholds } })
await call('admin', 'PUT', '/settings/thresholds', {
  expect: [422],
  label: 'SET-02 ngưỡng không tăng dần (→ 422)',
  body: { thresholds: settings.thresholds.map((t) => ({ ...t, minCount: 5 })) },
})
await call('admin', 'PUT', '/settings/notifications', { label: 'SET-03 updateNotifications (giữ nguyên)', body: settings.notifications })
await call('farmer', 'PUT', '/settings/notifications', { expect: [403], label: 'SET-03 (farmer → 403)', body: settings.notifications })
await call('admin', 'PUT', '/settings/schedule', { label: 'SET-04 updateSchedule (giữ nguyên)', body: settings.schedule ?? settings.monitoringSchedule })

// NOTIFICATIONS
const notes = await call('admin', 'GET', '/notifications', { label: 'NTF-01 list' })
if (notes?.length) await call('admin', 'POST', `/notifications/${notes[0].id}/read`, { expect: [204], label: 'NTF-02 markRead' })
await call('admin', 'POST', '/notifications/read-all', { expect: [204], label: 'NTF-03 markAllRead' })
await call('admin', 'GET', '/notifications/unread-count', { label: 'NTF-04 unreadCount' })

// Dọn dữ liệu kiểm thử (vẫn là thao tác hợp đồng: STA/PLOT/FARM delete)
await call('admin', 'DELETE', `/stations/${station.id}`, { expect: [204, 409], label: 'STA remove' })
await call('admin', 'DELETE', `/plots/${plot.id}`, { expect: [204, 409], label: 'PLOT remove' })
await call('admin', 'DELETE', `/farms/${farm.id}`, { expect: [204, 409], label: 'FARM remove' })

// AUTH-03
await call('farmer', 'POST', '/auth/logout', { expect: [204], label: 'AUTH-03 logout' })
await call('farmer', 'GET', '/auth/me', { expect: [401], label: 'AUTH-02 me sau logout (→ 401)' })

const failed = checks.filter((c) => c.result === 'FAIL')
const out = {
  generatedAt: new Date().toISOString(),
  api: API,
  note: 'Không chứa mật khẩu, token hay nội dung phản hồi; chỉ method/đường dẫn/status/mã lỗi/X-Request-ID.',
  totals: { checks: checks.length, pass: checks.length - failed.length, fail: failed.length },
  sessionsBefore: sessionsBefore?.length ?? null,
  checks,
}
const serialized = JSON.stringify(out, null, 2)
for (const t of Object.values(tokens)) if (t && serialized.includes(t)) throw new Error('Phát hiện token trong bằng chứng — dừng.')
for (const [, pw] of Object.values(ACCOUNTS)) if (pw && serialized.includes(pw)) throw new Error('Phát hiện mật khẩu trong bằng chứng — dừng.')
fs.mkdirSync(OUT_DIR, { recursive: true })
fs.writeFileSync(path.join(OUT_DIR, 'api-contract-smoke.json'), serialized)
console.log(`API contract smoke: ${out.totals.pass}/${out.totals.checks} PASS`)
process.exit(failed.length ? 1 : 0)
