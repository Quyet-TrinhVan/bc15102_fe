/**
 * BE-09 — kiểm thử trình duyệt thật (frontend http mode ↔ backend FastAPI thật ↔ PostgreSQL/MinIO ↔ YOLO thật).
 *
 * CHỈ chạy trên stack kiểm thử cô lập (agriguard-test). Script từ chối chạy nếu file env không có APP_ENV=test.
 * Mật khẩu demo được đọc tại runtime từ file env kiểm thử của backend (không nằm trong mã nguồn frontend,
 * không in ra, không ghi vào bằng chứng). Token chỉ tồn tại trong trình duyệt; bằng chứng mạng che URL ảnh ký.
 *
 * Biến môi trường:
 *   AGRIGUARD_E2E_ENV_FILE   đường dẫn tới bc15102_be/.env.test (bắt buộc)
 *   E2E_FRONTEND_URL         mặc định http://127.0.0.1:5173
 *   E2E_SAMPLE_DIR           thư mục ảnh kiểm thử (mặc định ../bc15102_be/datasets/test/images)
 *   E2E_OUT_DIR              mặc định artifacts/be09
 *   PLAYWRIGHT_MODULE        đường dẫn module playwright (mặc định 'playwright')
 *   CHROMIUM_EXECUTABLE      tuỳ chọn: đường dẫn chromium headless
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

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
const PASSWORDS = {
  admin: envVals.DEMO_ADMIN_PASSWORD,
  farmer: envVals.DEMO_FARMER_PASSWORD,
  technician: envVals.DEMO_TECHNICIAN_PASSWORD,
}
if (Object.values(PASSWORDS).some((v) => !v)) throw new Error('Thiếu mật khẩu demo trong file env test.')

const FE = process.env.E2E_FRONTEND_URL ?? 'http://127.0.0.1:5173'
const SAMPLE_DIR = process.env.E2E_SAMPLE_DIR ?? path.resolve('../bc15102_be/datasets/test/images')
const OUT = process.env.E2E_OUT_DIR ?? path.resolve('artifacts/be09')
const SHOTS = path.join(OUT, 'screenshots')
fs.mkdirSync(SHOTS, { recursive: true })
fs.mkdirSync(path.join(OUT, 'downloads'), { recursive: true })

const pwModule = process.env.PLAYWRIGHT_MODULE ?? 'playwright'
const { chromium } = await import(pwModule.startsWith('/') ? pathToFileURL(pwModule).href : pwModule)
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {})

const network = []
const consoleErrors = []
const results = []
const facts = {}
const redact = (u) =>
  u
    .replace(/\/images\/v\d+\.[^/?#\s]+/g, '/images/v1.<signed-token-redacted>')
    .replace(/(token|access_token|signature)=[^&]+/gi, '$1=<redacted>')

async function newPage(role) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
  const page = await ctx.newPage()
  page.on('response', async (res) => {
    const url = res.url()
    if (!/\/api\/v1\//.test(url)) return
    const req = res.request()
    network.push({
      at: new Date().toISOString(),
      role,
      method: req.method(),
      path: redact(new URL(url).pathname + new URL(url).search),
      status: res.status(),
      requestId: res.headers()['x-request-id'] ?? null,
      contentType: (res.headers()['content-type'] ?? '').split(';')[0],
    })
  })
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push({ role, text: redact(m.text()).slice(0, 300) })
  })
  page.on('pageerror', (e) => consoleErrors.push({ role, text: '[pageerror] ' + e.message.slice(0, 300) }))
  return page
}

async function login(page, role, { remember = true } = {}) {
  await page.goto(FE + '/login')
  await page.fill('#identifier', `${role}@agriguard.demo`)
  await page.fill('#password', PASSWORDS[role])
  if (remember) await page.check('#remember').catch(() => {})
  await page.click('button[type=submit]')
  await page.waitForURL('**/dashboard', { timeout: 20000 })
}

const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name), fullPage: true })

async function step(id, title, fn) {
  const started = Date.now()
  try {
    const detail = (await fn()) ?? ''
    results.push({ id, title, status: 'PASS', ms: Date.now() - started, detail })
    console.log(`PASS ${id} ${title}${detail ? ' — ' + detail : ''}`)
  } catch (e) {
    results.push({ id, title, status: 'FAIL', ms: Date.now() - started, detail: String(e.message).split('\n')[0] })
    console.log(`FAIL ${id} ${title}: ${String(e.message).split('\n')[0]}`)
  }
}

/** Gọi API trong trình duyệt bằng token đang lưu (token không rời trình duyệt, chỉ trả status). */
const apiStatus = (page, method, p, body) =>
  page.evaluate(
    async ({ method, p, body }) => {
      const raw = localStorage.getItem('agriguard.auth.session') ?? sessionStorage.getItem('agriguard.auth.session')
      const tok = raw ? JSON.parse(raw).accessToken : ''
      const base = (window.__AGRIGUARD_API__ ?? '') || ''
      const res = await fetch((base || '') + p, {
        method,
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      let code = null
      try {
        code = (await res.json())?.error?.code ?? null
      } catch {
        /* empty */
      }
      return { status: res.status, code }
    },
    { method, p, body },
  )

const API = (process.env.E2E_API_BASE ?? 'http://127.0.0.1:18100/api/v1').replace(/\/$/, '')

// ------------------------------------------------------------------ scenarios
const admin = await newPage('ADMIN')
const tech = await newPage('TECHNICIAN')
const farmer = await newPage('FARMER')

await step('E2E-01', 'Đăng nhập: sai mật khẩu bị từ chối, đúng mật khẩu vào Dashboard (3 vai trò)', async () => {
  await admin.goto(FE + '/login')
  await shot(admin, '01-login.png')
  await admin.fill('#identifier', 'admin@agriguard.demo')
  await admin.fill('#password', 'sai-mat-khau-e2e')
  await admin.click('button[type=submit]')
  await admin.getByRole('alert').first().waitFor({ timeout: 10000 })
  const msg = (await admin.getByRole('alert').first().innerText()).trim()
  await login(admin, 'admin')
  await login(tech, 'technician')
  await login(farmer, 'farmer', { remember: false })
  return `thông báo lỗi: "${msg.slice(0, 80)}"`
})

await step('E2E-02', 'Dashboard trên dữ liệu thật, phân biệt "chưa có dữ liệu" với 0', async () => {
  await admin.goto(FE + '/dashboard')
  await admin.getByText('Tổng số trạm giám sát').first().waitFor()
  await admin.waitForLoadState('networkidle')
  await shot(admin, '02-dashboard-initial.png')
  const noData = await admin.getByText('Chưa có dữ liệu').count()
  return `số ô "Chưa có dữ liệu": ${noData}`
})

await step('E2E-03', 'Vườn, lô, danh sách trạm và chi tiết trạm (telemetry null hiển thị đúng)', async () => {
  await admin.goto(FE + '/farms')
  await admin.getByText('Vườn cam Cao Phong').first().waitFor()
  await admin.goto(FE + '/stations')
  await admin.getByText('CP-01').first().waitFor()
  await shot(admin, '03-stations.png')
  await admin.goto(FE + '/stations/1')
  await admin.getByText('Trạng thái thiết bị').first().waitFor()
  await admin.waitForLoadState('networkidle')
  await shot(admin, '04-station-detail.png')
  const pin = await admin.getByText('Pin: chưa có dữ liệu').count()
  return `nhãn pin null: ${pin}`
})

await step('E2E-04', 'Thay tấm bẫy (TRAP-01) bởi kỹ thuật viên — phiên mới được tạo', async () => {
  await tech.goto(FE + '/stations/2')
  await tech.getByText('Phiên bẫy hiện tại').first().waitFor()
  await tech.waitForLoadState('networkidle')
  const before = (await tech.locator('dt:has-text("Mã phiên") + dd').first().innerText()).trim()
  await tech.getByRole('button', { name: 'Thay tấm bẫy' }).first().click()
  await tech.getByRole('dialog').waitFor()
  await tech.fill('#ts-note', 'E2E BE-09: thay tấm bẫy kiểm thử')
  await tech.getByRole('dialog').getByRole('button', { name: 'Thay tấm bẫy' }).click()
  await tech.getByRole('dialog').waitFor({ state: 'detached', timeout: 15000 })
  await tech.waitForLoadState('networkidle')
  await tech.waitForTimeout(800)
  const after = (await tech.locator('dt:has-text("Mã phiên") + dd').first().innerText()).trim()
  await shot(tech, '05-trap-replaced.png')
  if (before === after) throw new Error(`mã phiên không đổi (${before})`)
  facts.trapSession = { before, after }
  return `${before} → ${after}`
})

await step('E2E-05', 'Nhận diện AI thật với ảnh mẫu (DET-02 sampleId) + hiệu chỉnh + lưu ADJUSTED', async () => {
  await tech.goto(FE + '/ai-detection?station=1')
  await tech.getByText('V1 B01 20260906 02').first().waitFor({ timeout: 20000 })
  await tech.getByRole('button', { name: /V1 B01 20260906 02/ }).first().click()
  const t0 = Date.now()
  await tech.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await tech.getByText('Đang gửi ảnh và chạy mô hình trên máy chủ').waitFor({ timeout: 5000 }).catch(() => {})
  await tech.getByRole('button', { name: /Xác nhận & lưu kết quả|Lưu kết quả đã hiệu chỉnh/ }).waitFor({ timeout: 180000 })
  const elapsed = Date.now() - t0
  await tech.waitForTimeout(1500)
  const raw = (await tech.getByTestId('detection-raw-count').innerText()).replace(/\D+/g, '')
  const detId = (await tech.locator('dt:has-text("Mã kết quả") + dd').first().innerText()).trim()
  await shot(tech, '06-detection-sample-result.png')
  // Hiệu chỉnh: loại khung 1 (nếu có) và vẽ thêm 1 khung thủ công
  if (Number(raw) > 0) {
    await tech.getByRole('button', { name: 'Loại khung nhận diện sai' }).click()
    await tech.getByRole('button', { name: /^Khung 1$/ }).last().click()
  }
  await tech.getByRole('button', { name: 'Vẽ thêm khung bị bỏ sót' }).click()
  const surface = tech.locator('.cursor-crosshair').last()
  const bb = await surface.boundingBox()
  await tech.mouse.move(bb.x + bb.width * 0.02, bb.y + bb.height * 0.02)
  await tech.mouse.down()
  await tech.mouse.move(bb.x + bb.width * 0.07, bb.y + bb.height * 0.05, { steps: 6 })
  await tech.mouse.up()
  await tech.fill('#det-note', 'E2E BE-09: loại 1 khung, vẽ thêm 1 khung')
  await tech.getByRole('button', { name: 'Lưu kết quả đã hiệu chỉnh' }).click()
  await tech.getByText('Đã lưu vào lịch sử giám sát').waitFor({ timeout: 20000 })
  const verified = (await tech.getByTestId('detection-count').innerText()).trim()
  const alert = await tech.getByTestId('detection-alert').count()
  await shot(tech, '07-detection-sample-saved.png')
  facts.sampleDetection = { detectionId: detId, rawCount: Number(raw), verifiedCount: Number(verified), alertShown: alert > 0, uiWaitMs: elapsed }
  return `detection=${detId} raw=${raw} verified=${verified} alert=${alert > 0} (${elapsed} ms)`
})

await step('E2E-06', 'Tải ảnh lên (multipart, ảnh gốc) → kết quả thật → tải lại cùng ảnh → duplicate → xác nhận VERIFIED', async () => {
  const file = path.join(SAMPLE_DIR, 'V1 B01 20260906 03.jpg')
  await farmer.goto(FE + '/ai-detection?station=2')
  await farmer.getByTestId('detection-file-input').setInputFiles(file)
  await farmer.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await farmer.getByRole('button', { name: /Xác nhận & lưu kết quả|Lưu kết quả đã hiệu chỉnh/ }).waitFor({ timeout: 180000 })
  await farmer.waitForTimeout(1500)
  const det1 = (await farmer.locator('dt:has-text("Mã kết quả") + dd').first().innerText()).trim()
  const raw = (await farmer.getByTestId('detection-raw-count').innerText()).replace(/\D+/g, '')
  await shot(farmer, '08-detection-upload-result.png')
  await farmer.getByRole('button', { name: 'Phân tích ảnh khác' }).click()
  await farmer.getByTestId('detection-file-input').setInputFiles(file)
  await farmer.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await farmer.getByText('Ảnh trùng với một ảnh đã phân tích').waitFor({ timeout: 180000 })
  const det2 = (await farmer.locator('dt:has-text("Mã kết quả") + dd').first().innerText()).trim()
  await shot(farmer, '09-detection-duplicate.png')
  if (det1 !== det2) throw new Error(`duplicate trả kết quả khác (${det1} vs ${det2})`)
  await farmer.getByRole('button', { name: 'Xác nhận & lưu kết quả' }).click()
  await farmer.getByText('Đã lưu vào lịch sử giám sát').waitFor({ timeout: 20000 })
  const verified = (await farmer.getByTestId('detection-count').innerText()).trim()
  facts.uploadDetection = { detectionId: det1, rawCount: Number(raw), verifiedCount: Number(verified) }
  return `detection=${det1} raw=${raw} verified=${verified}; duplicate trả cùng id`
})

await step('E2E-07', 'Cảnh báo: tiếp nhận → giao → đang xử lý → ghi chú → đính kèm ảnh (multipart) → đóng có kết quả', async () => {
  await tech.goto(FE + '/alerts')
  await tech.waitForLoadState('networkidle')
  const link = tech.locator('a[href^="/alerts/"]:visible').first()
  if ((await link.count()) === 0) return 'KHÔNG có cảnh báo (số đếm chưa vượt ngưỡng) — bỏ qua luồng xử lý'
  await link.click()
  await tech.getByText('Thông tin cảnh báo').waitFor()
  await tech.waitForLoadState('networkidle')
  const code = await tech.locator('h1').first().innerText()
  await shot(tech, '10-alert-detail.png')
  const ack = tech.getByRole('button', { name: 'Tiếp nhận' })
  if (await ack.count()) {
    await ack.click()
    await tech.getByRole('button', { name: 'Bắt đầu xử lý' }).waitFor()
  }
  await tech.getByRole('combobox', { name: 'Người phụ trách' }).click()
  await tech.getByRole('option').first().click()
  await tech.waitForLoadState('networkidle')
  const start = tech.getByRole('button', { name: 'Bắt đầu xử lý' })
  if (await start.count()) await start.click()
  await tech.waitForLoadState('networkidle')
  await tech.getByLabel('Ghi chú').fill('E2E BE-09: đã kiểm tra hiện trường quanh trạm')
  await tech.getByRole('button', { name: 'Thêm ghi chú' }).click()
  await tech.waitForLoadState('networkidle')
  const fileInput = tech.locator('input[type=file]').first()
  await fileInput.setInputFiles(path.join(SAMPLE_DIR, 'V1 B01 20260906 04.jpg'))
  await tech.getByText(/1\/6 ảnh đính kèm/).waitFor({ timeout: 30000 })
  await tech.getByRole('button', { name: 'Hoàn tất xử lý' }).click()
  await tech.fill('#resolve-note', 'E2E BE-09: đã thay bẫy, tiếp tục theo dõi 3 ngày')
  await tech.getByRole('button', { name: 'Đóng cảnh báo' }).click()
  await tech.getByText('Kết quả xử lý').first().waitFor({ timeout: 15000 })
  await tech.waitForTimeout(800)
  await shot(tech, '11-alert-resolved.png')
  facts.alert = { title: code }
  return `cảnh báo "${code.slice(0, 80)}" đã đóng`
})

await step('E2E-08', 'Nhật ký (nông dân): tạo nhật ký → tải ảnh đính kèm qua JRN-06 → hiển thị', async () => {
  await farmer.goto(FE + '/journals')
  await farmer.getByRole('button', { name: 'Thêm nhật ký' }).first().click()
  await farmer.getByRole('dialog').waitFor()
  await farmer.fill('#j-title', 'E2E BE-09 kiểm tra lộc non lô A')
  await farmer.fill('#j-content', 'Kiểm tra 30 chồi lộc non quanh trạm CP-01, ghi nhận rầy trên 3 chồi.')
  await farmer.getByRole('dialog').locator('input[type=file]').setInputFiles(path.join(SAMPLE_DIR, 'V1 B01 20260906 05.jpg'))
  await farmer.getByText('Chờ tải lên').waitFor()
  await farmer.getByRole('button', { name: 'Lưu nhật ký' }).click()
  await farmer.getByRole('dialog').waitFor({ state: 'detached', timeout: 30000 })
  await farmer.waitForLoadState('networkidle')
  await farmer.getByText('E2E BE-09 kiểm tra lộc non lô A').first().waitFor()
  await shot(farmer, '12-journals.png')
  return 'nhật ký + 1 ảnh đính kèm'
})

await step('E2E-09', 'Giám sát dịch hại + Dashboard sau khi có dữ liệu đã xác minh', async () => {
  await admin.goto(FE + '/monitoring')
  await admin.waitForLoadState('networkidle')
  await admin.waitForTimeout(1200)
  await shot(admin, '13-monitoring.png')
  await admin.goto(FE + '/dashboard')
  await admin.waitForLoadState('networkidle')
  await admin.waitForTimeout(1200)
  await shot(admin, '14-dashboard-after.png')
})

await step('E2E-10', 'Báo cáo: xem trước từ backend → tạo & lưu → tải CSV có xác thực (UTF-8 BOM)', async () => {
  await admin.goto(FE + '/reports')
  await admin.getByText('Bản xem trước (chưa lưu)').waitFor({ timeout: 20000 })
  await admin.getByRole('button', { name: 'Tạo & lưu' }).click()
  await admin.getByText(/Báo cáo đã lưu /).first().waitFor({ timeout: 20000 })
  const [dl] = await Promise.all([admin.waitForEvent('download', { timeout: 20000 }), admin.getByRole('button', { name: 'Tải CSV' }).click()])
  const name = dl.suggestedFilename()
  const target = path.join(OUT, 'downloads', name)
  await dl.saveAs(target)
  const buf = fs.readFileSync(target)
  const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
  await shot(admin, '15-reports.png')
  facts.report = { fileName: name, bytes: buf.length, utf8Bom: bom }
  if (!bom) throw new Error('CSV không có UTF-8 BOM')
  return `${name} (${buf.length} B, BOM=${bom})`
})

await step('E2E-11', 'Cài đặt & phân quyền: admin sửa được ngưỡng; nông dân chỉ xem; API từ chối thao tác vượt quyền', async () => {
  await admin.goto(FE + '/settings?tab=thresholds')
  await admin.getByText('Ngưỡng cảnh báo theo số rầy').waitFor()
  await shot(admin, '16-settings-thresholds-admin.png')
  const adminSave = await admin.getByRole('button', { name: 'Lưu ngưỡng' }).count()
  await farmer.goto(FE + '/settings?tab=thresholds')
  await farmer.getByText('Chỉ Quản trị viên được thay đổi ngưỡng cảnh báo.').waitFor()
  const farmerSave = await farmer.getByRole('button', { name: 'Lưu ngưỡng' }).count()
  await shot(farmer, '17-settings-farmer-readonly.png')
  await farmer.goto(FE + '/stations/1')
  await farmer.getByText('Phiên bẫy hiện tại').waitFor()
  const farmerReplaceBtn = await farmer.getByRole('button', { name: 'Thay tấm bẫy' }).count()
  const r1 = await apiStatus(farmer, 'POST', `${API}/stations/1/trap-sessions`, {})
  const r2 = await apiStatus(farmer, 'PUT', `${API}/settings/thresholds`, { thresholds: [] })
  const r3 = await apiStatus(farmer, 'DELETE', `${API}/farms/1`)
  facts.rbac = { adminSaveButton: adminSave, farmerSaveButton: farmerSave, farmerReplaceButton: farmerReplaceBtn, apiTrapSession: r1, apiThresholds: r2, apiDeleteFarm: r3 }
  if (adminSave !== 1 || farmerSave !== 0 || farmerReplaceBtn !== 0) throw new Error('ẩn/hiện thao tác theo quyền sai')
  if (r1.status !== 403 || r2.status !== 403 || r3.status !== 403) throw new Error(`API không trả 403: ${JSON.stringify([r1, r2, r3])}`)
  return `UI ẩn thao tác; API 403 (${r1.code}, ${r2.code}, ${r3.code})`
})

await step('E2E-12', 'Hết phiên: token bị thu hồi phía máy chủ → giao diện về trang đăng nhập, không dùng dữ liệu cũ', async () => {
  const r = await apiStatus(admin, 'POST', `${API}/auth/logout`)
  await admin.goto(FE + '/alerts')
  await admin.waitForURL('**/login', { timeout: 20000 })
  await admin.waitForTimeout(500)
  await shot(admin, '18-session-expired.png')
  const stored = await admin.evaluate(() => localStorage.getItem('agriguard.auth.session') ?? sessionStorage.getItem('agriguard.auth.session'))
  if (stored) throw new Error('token vẫn còn lưu sau 401')
  return `logout API ${r.status}; chuyển về /login, token đã xoá`
})

await step('E2E-13', 'Chuông thông báo dùng unread-count của máy chủ', async () => {
  await tech.goto(FE + '/dashboard')
  await tech.waitForLoadState('networkidle')
  const label = await tech.getByRole('button', { name: /^Thông báo/ }).first().getAttribute('aria-label')
  const hit = network.some((n) => n.path.startsWith('/api/v1/notifications/unread-count') && n.status === 200)
  if (!hit) throw new Error('không gọi /notifications/unread-count')
  await tech.getByRole('button', { name: /^Thông báo/ }).first().click()
  await tech.waitForTimeout(600)
  await shot(tech, '19-notifications.png')
  return label ?? ''
})

await browser.close()

// ------------------------------------------------------------------ evidence
const leaked = JSON.stringify(network).match(/Bearer|accessToken|password/i)
fs.writeFileSync(path.join(OUT, 'network-evidence.json'), JSON.stringify({ generatedAt: new Date().toISOString(), frontend: FE, api: API, count: network.length, requests: network }, null, 2))
fs.writeFileSync(
  path.join(OUT, 'browser-test-report.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), frontend: FE, api: API, results, facts, consoleErrors, secretScanOfNetworkEvidence: leaked ? 'FOUND' : 'CLEAN' }, null, 2),
)
const pass = results.filter((r) => r.status === 'PASS').length
console.log(`\n${pass}/${results.length} PASS · console errors: ${consoleErrors.length} · network: ${network.length} · secret scan: ${leaked ? 'FOUND' : 'CLEAN'}`)
process.exit(pass === results.length ? 0 : 1)
