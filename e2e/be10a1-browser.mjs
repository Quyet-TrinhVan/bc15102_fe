#!/usr/bin/env node
/**
 * BE-10A.1 — Quan sát lịch sử DEMO trên trình duyệt thật (stack kiểm thử cô lập `agriguard-test`,
 * backend chạy `tests.browser_stack serve 18100 --historical-demo`, DB vừa reset + seed + samples).
 *
 *   H01  Form ở chế độ DEMO: nhãn "Thời điểm quan sát", nhãn "Chế độ DEMO", gợi ý, phiên hiện tại
 *   H02  FARMER, CP-01, ngày quá khứ trước phiên đang hoạt động, ảnh mẫu 01, bấm đúp → 1 request,
 *        YOLO thật, phiên lịch sử DEMO tự tạo, xác nhận
 *   H03  "Phân tích ảnh khác" xóa thời điểm cũ; ngày quá khứ khác, dùng lại ảnh mẫu 01 → bản ghi mới
 *   H04  Trình duyệt ở múi giờ America/New_York: tải ảnh thật từ máy tính, giờ nhập là giờ Việt Nam
 *   H05  Thời điểm tương lai → lỗi trên form, không gửi request
 *   H06  Giám sát: 3 quan sát đúng ngày, nhãn DEMO, cột "Cao nhất trong phiên", xu hướng theo ngày
 *   H07  Báo cáo giám sát dịch hại cho khoảng chứa 3 quan sát → tải CSV (BOM, ghi chú DEMO)
 *   H08  Tải lại trình duyệt: dữ liệu còn nguyên; trạm vẫn giữ phiên hiện tại, "Chưa có dữ liệu"
 *
 * Biến môi trường như be10a-browser.mjs (AGRIGUARD_E2E_ENV_FILE bắt buộc, E2E_FRONTEND_URL,
 * E2E_API_BASE, E2E_OUT_DIR mặc định artifacts/be10a1). Không in/lưu mật khẩu hay token.
 * Không có số đếm kỳ vọng cứng: mọi so sánh dùng số do mô hình trả về.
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
const PASSWORDS = { farmer: envVals.DEMO_FARMER_PASSWORD }
if (!PASSWORDS.farmer) throw new Error('Thiếu mật khẩu demo trong file env test.')

const FE = process.env.E2E_FRONTEND_URL ?? 'http://127.0.0.1:4173'
const API = (process.env.E2E_API_BASE ?? 'http://127.0.0.1:18100/api/v1').replace(/\/$/, '')
const SAMPLE = 'V1 B01 20260906 01'
const UPLOAD_FILE = path.resolve(path.dirname(envFile), 'datasets/test/images/V1 B01 20260906 02.jpg')
const STATION = '1'
const OUT = process.env.E2E_OUT_DIR ?? path.resolve('artifacts/be10a1')
const SHOTS = path.join(OUT, 'screenshots')
const RESULTS_DIR = path.join(OUT, 'test-results')
for (const d of [SHOTS, RESULTS_DIR, path.join(OUT, 'downloads')]) fs.mkdirSync(d, { recursive: true })
if (!fs.existsSync(UPLOAD_FILE)) throw new Error('Thiếu ảnh thật để tải lên (datasets/test/images).')

const pwModule = process.env.PLAYWRIGHT_MODULE ?? 'playwright'
const { chromium } = await import(pwModule.startsWith('/') ? pathToFileURL(pwModule).href : pwModule)
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {})

const results = []
const facts = { observations: [] }
const network = []
const consoleErrors = []
const pages = []
const redact = (u) =>
  u.replace(/\/images\/v\d+\.[^/?#\s]+/g, '/images/v1.<signed-token-redacted>').replace(/(token|access_token|signature)=[^&]+/gi, '$1=<redacted>')

async function step(id, title, fn) {
  const t = Date.now()
  try {
    const detail = (await fn()) ?? ''
    results.push({ id, title, status: 'PASS', ms: Date.now() - t, detail })
    console.log(`PASS ${id} ${title} — ${detail}`)
  } catch (e) {
    results.push({ id, title, status: 'FAIL', ms: Date.now() - t, detail: String(e.message).split('\n')[0] })
    console.log(`FAIL ${id} ${title}: ${String(e.message).split('\n')[0]}`)
    if (process.env.E2E_DEBUG) console.log(e.message)
    for (const [label, p] of pages) await p.screenshot({ path: path.join(SHOTS, `fail-${id}-${label}.png`), fullPage: true }).catch(() => {})
  }
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name), fullPage: true })
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg)
}

async function newPage(label, timezoneId = 'Asia/Ho_Chi_Minh') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, locale: 'vi-VN', timezoneId })
  const page = await ctx.newPage()
  pages.push([label, page])
  page.on('response', (r) => {
    const url = r.url()
    if (!/\/api\/v1\//.test(url) || /\/images\//.test(url)) return
    const u = new URL(url)
    network.push({ ctx: label, method: r.request().method(), path: redact(u.pathname + u.search), status: r.status(), requestId: r.headers()['x-request-id'] ?? null })
  })
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push({ ctx: label, text: redact(m.text()).slice(0, 300) }))
  page.on('pageerror', (e) => consoleErrors.push({ ctx: label, text: '[pageerror] ' + e.message.slice(0, 300) }))
  return page
}

async function login(page, role) {
  await page.goto(FE + '/login')
  await page.fill('#identifier', `${role}@agriguard.demo`)
  await page.fill('#password', PASSWORDS[role])
  await page.click('button[type=submit]')
  await page.waitForURL('**/dashboard', { timeout: 20000 })
}

const isPost = (r, re) => r.request().method() === 'POST' && re.test(new URL(r.url()).pathname)
const isGet = (r, re) => r.request().method() === 'GET' && re.test(new URL(r.url()).pathname)
const analyzeCount = (label) => network.filter((n) => n.ctx === label && n.method === 'POST' && n.path.startsWith('/api/v1/detections/analyze')).length

/** Ngày lịch Việt Nam cách hôm nay `offset` ngày (YYYY-MM-DD) và thời điểm `HH:mm` giờ Việt Nam. */
function vnDay(offset) {
  const now = new Date(Date.now() + 7 * 3600_000) // đồng hồ tường UTC+7 biểu diễn bằng UTC
  now.setUTCDate(now.getUTCDate() + offset)
  return now.toISOString().slice(0, 10)
}
const vnInput = (offset, hhmm) => `${vnDay(offset)}T${hhmm}`
const vnIso = (offset, hhmm) => new Date(`${vnDay(offset)}T${hhmm}:00+07:00`).toISOString()
const vnDisplay = (offset) => vnDay(offset).split('-').reverse().join('/')
const dd = (page, label) => page.locator(`xpath=//dt[normalize-space()="${label}"]/following-sibling::dd[1]`).last()

/** Phân tích (bấm hoặc bấm đúp), xác nhận VERIFIED, trả về dữ liệu thật từ phản hồi máy chủ. */
async function analyzeAndConfirm(page, label, { dbl = false } = {}) {
  const before = analyzeCount(label)
  const resP = page.waitForResponse((r) => isPost(r, /\/api\/v1\/detections\/analyze$/), { timeout: 180000 })
  const button = page.getByRole('button', { name: 'Phân tích bằng AI' })
  if (dbl) await button.dblclick()
  else await button.click()
  const res = await resP
  const body = await res.json()
  assert(res.status() === 201, `analyze ${res.status()}: ${body?.detail ?? ''}`)
  await page.getByRole('button', { name: /Xác nhận & lưu kết quả|Lưu kết quả đã hiệu chỉnh/ }).waitFor({ timeout: 30000 })
  await page.waitForTimeout(500)
  const requests = analyzeCount(label) - before
  const sessionText = (await dd(page, 'Phiên bẫy').innerText()).trim()
  const timeText = (await dd(page, 'Thời điểm quan sát').innerText()).trim()
  const confirmP = page.waitForResponse((r) => isPost(r, /\/detections\/[^/]+\/confirm$/), { timeout: 30000 })
  await page.getByRole('button', { name: 'Xác nhận & lưu kết quả' }).click()
  const confirm = await confirmP
  const saved = await confirm.json()
  assert(confirm.status() === 200, `confirm ${confirm.status()}`)
  return { body, saved, requests, sessionText, timeText, requestId: res.headers()['x-request-id'] }
}

function record(id, offset, hhmm, source, r) {
  const det = r.body.detection
  const o = {
    step: id,
    source,
    selectedLocal: `${vnDisplay(offset)} ${hhmm} (giờ Việt Nam)`,
    capturedAt: r.body.image.capturedAt,
    capturedAtSource: r.body.image.capturedAtSource,
    imageId: r.body.image.id,
    detectionId: det.id,
    rawCount: det.rawCount,
    verifiedCount: r.saved.detection.verifiedCount,
    verification: r.saved.detection.verification,
    trapSession: { id: r.body.trapSession?.id, code: r.body.trapSession?.code, origin: r.body.trapSession?.origin, status: r.body.trapSession?.status },
    alert: r.saved.alert ? r.saved.alert.code : null,
    analyzeRequests: r.requests,
    requestId: r.requestId,
  }
  facts.observations.push(o)
  return o
}

// ------------------------------------------------------------------ scenarios
const D1 = { offset: -10, hhmm: '17:09' }
const D2 = { offset: -7, hhmm: '08:00' }
const D3 = { offset: -4, hhmm: '09:30' }

const farmer = await newPage('FARMER')
await login(farmer, 'farmer')
let activeSession = null

await step('H01', 'Form nhận diện ở chế độ DEMO (backend bật cấu hình)', async () => {
  const settingsP = farmer.waitForResponse((r) => isGet(r, /\/api\/v1\/settings$/), { timeout: 20000 })
  const stationsP = farmer.waitForResponse((r) => isGet(r, /\/api\/v1\/stations$/), { timeout: 20000 })
  await farmer.goto(`${FE}/ai-detection?station=${STATION}`)
  const settings = await (await settingsP).json()
  const stations = await (await stationsP).json()
  assert(settings.demoHistoricalObservations === true, 'backend chưa bật DEMO_HISTORICAL_OBSERVATIONS_ENABLED')
  activeSession = stations.find((s) => s.station.id === STATION).currentSession
  await farmer.locator('label[for="det-captured"]', { hasText: 'Thời điểm quan sát' }).waitFor({ timeout: 20000 })
  await farmer.getByText('Chế độ DEMO').first().waitFor()
  await farmer.getByText(/Có thể chọn ngày trong quá khứ/).waitFor()
  await farmer.getByText('Máy chủ sẽ sử dụng thời điểm nhận ảnh.').waitFor()
  await farmer.getByTestId('historical-session-note').waitFor()
  assert((await farmer.inputValue('#det-captured')) === '', 'trường thời điểm không trống khi mở form')
  await shot(farmer, '01-h01-form-demo-mode.png')
  return `phiên hiện tại ${activeSession.code} (ACTIVE từ ${activeSession.startedAt}); nhãn + gợi ý DEMO hiển thị`
})

await step('H02', 'Ảnh mẫu 01 + ngày trước phiên đang hoạt động, bấm đúp → 1 request, YOLO thật, phiên DEMO tự tạo', async () => {
  await farmer.fill('#det-captured', vnInput(D1.offset, D1.hhmm))
  await farmer.getByRole('button', { name: new RegExp(SAMPLE) }).first().click()
  const r = await analyzeAndConfirm(farmer, 'FARMER', { dbl: true })
  const o = record('H02', D1.offset, D1.hhmm, 'SAMPLE', r)
  assert(r.requests === 1, `bấm đúp gửi ${r.requests} request analyze`)
  assert(o.capturedAt.startsWith(vnIso(D1.offset, D1.hhmm).slice(0, 16)), `capturedAt ${o.capturedAt} ≠ thời điểm đã chọn`)
  assert(o.capturedAtSource === 'DEMO_OBSERVATION', o.capturedAtSource)
  assert(o.trapSession.origin === 'DEMO_HISTORICAL' && o.trapSession.status === 'CLOSED', 'không phải phiên lịch sử DEMO')
  assert(o.trapSession.id !== activeSession.id, 'quan sát lịch sử bị gán vào phiên hiện tại')
  assert(r.sessionText.includes(o.trapSession.code) && r.sessionText.includes('phiên lịch sử DEMO'), r.sessionText)
  assert(r.timeText.includes(vnDisplay(D1.offset)) && r.timeText.includes(D1.hhmm) && r.timeText.includes('DEMO'), r.timeText)
  assert(o.rawCount === r.body.detection.boxes.length, 'rawCount ≠ số box')
  assert(o.verifiedCount === o.rawCount && o.alert === null, 'xác nhận/ cảnh báo không đúng')
  await shot(farmer, '02-h02-sample-historical-confirmed.png')
  return `det ${o.detectionId}: ${o.rawCount} rầy (YOLO), phiên ${o.trapSession.code}, ${r.timeText}; 1 request dù bấm đúp`
})

await step('H03', '"Phân tích ảnh khác" xóa thời điểm cũ; ngày quá khứ khác, dùng lại ảnh mẫu 01', async () => {
  await farmer.getByRole('button', { name: 'Phân tích ảnh khác' }).click()
  assert((await farmer.inputValue('#det-captured')) === '', 'thời điểm cũ vẫn còn sau "Phân tích ảnh khác"')
  await farmer.fill('#det-captured', vnInput(D2.offset, D2.hhmm))
  await farmer.getByRole('button', { name: new RegExp(SAMPLE) }).first().click()
  assert((await farmer.inputValue('#det-captured')) === vnInput(D2.offset, D2.hhmm), 'đổi ảnh ghi đè thời điểm đã nhập')
  const r = await analyzeAndConfirm(farmer, 'FARMER')
  const o = record('H03', D2.offset, D2.hhmm, 'SAMPLE', r)
  const first = facts.observations[0]
  assert(r.body.duplicate !== true && o.detectionId !== first.detectionId, 'ảnh dùng lại bị coi là trùng')
  assert(o.trapSession.origin === 'DEMO_HISTORICAL' && o.trapSession.id !== first.trapSession.id, 'hai ngày dùng chung phiên')
  assert(o.rawCount === first.rawCount, `cùng ảnh, cùng mô hình nhưng số đếm khác (${o.rawCount} ≠ ${first.rawCount})`)
  await shot(farmer, '03-h03-sample-reused-other-day.png')
  return `det ${o.detectionId}: ${o.rawCount} rầy, phiên ${o.trapSession.code}`
})

const nyc = await newPage('FARMER_NY', 'America/New_York')
await login(nyc, 'farmer')

await step('H04', 'Trình duyệt múi giờ New York: tải ảnh thật từ máy tính tại ngày quá khứ (giờ Việt Nam)', async () => {
  await nyc.goto(`${FE}/ai-detection?station=${STATION}`)
  await nyc.locator('label[for="det-captured"]', { hasText: 'Thời điểm quan sát' }).waitFor({ timeout: 20000 })
  await nyc.fill('#det-captured', vnInput(D3.offset, D3.hhmm))
  await nyc.getByTestId('detection-file-input').setInputFiles(UPLOAD_FILE)
  const r = await analyzeAndConfirm(nyc, 'FARMER_NY')
  const o = record('H04', D3.offset, D3.hhmm, 'UPLOAD', r)
  assert(new Date(o.capturedAt).getTime() === new Date(vnIso(D3.offset, D3.hhmm)).getTime(), `capturedAt ${o.capturedAt} ≠ ${vnIso(D3.offset, D3.hhmm)}`)
  assert(r.timeText.includes(vnDisplay(D3.offset)) && r.timeText.includes(D3.hhmm), `hiển thị ${r.timeText}`)
  assert(r.body.image.source === 'UPLOAD' && o.trapSession.origin === 'DEMO_HISTORICAL', 'nguồn/phiên sai')
  await shot(nyc, '04-h04-upload-historical-new-york-browser.png')
  return `det ${o.detectionId}: ${o.rawCount} rầy, ${o.capturedAt} (= ${D3.hhmm} giờ VN), phiên ${o.trapSession.code}`
})

await step('H05', 'Thời điểm ở tương lai → lỗi trên form, không gửi request', async () => {
  await farmer.getByRole('button', { name: 'Phân tích ảnh khác' }).click()
  await farmer.getByRole('button', { name: new RegExp(SAMPLE) }).first().click()
  await farmer.fill('#det-captured', vnInput(2, '10:00'))
  const before = analyzeCount('FARMER')
  await farmer.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await farmer.getByText('Thời điểm quan sát không được ở tương lai.').waitFor({ timeout: 5000 })
  await farmer.waitForTimeout(500)
  assert(analyzeCount('FARMER') === before, 'đã gửi request với thời điểm tương lai')
  await shot(farmer, '05-h05-future-rejected.png')
  return 'thông báo lỗi trên form, 0 request'
})

async function checkMonitoring(page, tag) {
  const recordsP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/monitoring\/records$/), { timeout: 30000 })
  const trendP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/monitoring\/trend$/), { timeout: 30000 })
  if (tag === 'reload') await page.reload()
  else await page.goto(FE + '/monitoring')
  const records = await (await recordsP).json()
  const trend = await (await trendP).json()
  await page.waitForLoadState('networkidle')
  const mine = facts.observations.map((o) => {
    const r = records.find((x) => x.detectionId === o.detectionId)
    assert(r, `quan sát ${o.detectionId} không có trong bảng giám sát`)
    assert(r.capturedAt === o.capturedAt && r.capturedAtSource === 'DEMO_OBSERVATION', `ngày quan sát sai cho ${o.detectionId}`)
    assert(r.trapCount === o.verifiedCount, 'số rầy trên bẫy sai')
    return r
  })
  for (const [o, d] of facts.observations.map((x, i) => [x, [D1, D2, D3][i]])) {
    const point = trend.points.find((p) => p.key === vnDay(d.offset))
    assert(point && point[STATION] === o.verifiedCount, `xu hướng ngày ${vnDay(d.offset)} = ${point?.[STATION]}, kỳ vọng ${o.verifiedCount}`)
  }
  await page.getByText('Cao nhất trong phiên').first().waitFor({ timeout: 20000 })
  const demoTags = await page.getByText('DEMO', { exact: true }).count()
  assert(demoTags >= 3, `chỉ thấy ${demoTags} nhãn DEMO trong bảng`)
  return { records: mine.length, demoTags }
}

await step('H06', 'Giám sát: 3 quan sát đúng ngày đã chọn, nhãn DEMO, xu hướng theo ngày quan sát', async () => {
  const m = await checkMonitoring(farmer, 'goto')
  await shot(farmer, '06-h06-monitoring.png')
  return `${m.records} quan sát đúng ngày (${[D1, D2, D3].map((d) => vnDisplay(d.offset)).join(', ')}); ${m.demoTags} nhãn DEMO; xu hướng khớp`
})

await step('H07', 'Báo cáo giám sát dịch hại cho khoảng chứa 3 quan sát → CSV', async () => {
  await farmer.goto(FE + '/reports')
  await farmer.getByText('Bản xem trước (chưa lưu)').waitFor({ timeout: 20000 })
  await farmer.locator('label', { hasText: 'Báo cáo giám sát dịch hại' }).click()
  await farmer.fill('#rp-from', vnDay(D1.offset - 1))
  await farmer.fill('#rp-to', vnDay(D3.offset + 1))
  await farmer.waitForTimeout(1500)
  const createP = farmer.waitForResponse((r) => isPost(r, /\/api\/v1\/reports$/), { timeout: 30000 })
  await farmer.getByRole('button', { name: 'Tạo & lưu' }).click()
  const createdRes = await createP
  const created = await createdRes.json()
  assert(createdRes.status() === 201, `tạo báo cáo ${createdRes.status()}`)
  assert(created.params.type === 'PEST_MONITORING', created.params.type)
  assert(created.disclaimer.some((t) => t.includes('3 quan sát lịch sử DEMO')), 'thiếu ghi chú nguồn dữ liệu DEMO')
  await farmer.getByText(/Báo cáo đã lưu /).first().waitFor({ timeout: 20000 })
  const [dl] = await Promise.all([farmer.waitForEvent('download', { timeout: 20000 }), farmer.getByRole('button', { name: 'Tải CSV' }).click()])
  const target = path.join(OUT, 'downloads', dl.suggestedFilename())
  await dl.saveAs(target)
  const buf = fs.readFileSync(target)
  const text = buf.toString('utf8')
  assert(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, 'CSV không có BOM')
  for (const o of facts.observations) assert(text.includes(o.trapSession.code), `CSV thiếu phiên ${o.trapSession.code}`)
  assert(text.includes('quan sát lịch sử DEMO'), 'CSV thiếu ghi chú DEMO')
  await shot(farmer, '07-h07-report.png')
  facts.report = { id: created.report.id, code: created.report.code, from: created.params.from, to: created.params.to, file: dl.suggestedFilename(), bytes: buf.length, rows: created.table.rows.length, requestId: createdRes.headers()['x-request-id'] }
  return `${created.report.code} (${created.params.from} → ${created.params.to}), ${created.table.rows.length} dòng, ${dl.suggestedFilename()} ${buf.length} B, BOM, ghi chú DEMO`
})

await step('H08', 'Tải lại trình duyệt: dữ liệu còn; trạm giữ phiên hiện tại và "Chưa có dữ liệu"', async () => {
  await farmer.goto(FE + '/monitoring')
  await farmer.waitForLoadState('networkidle')
  const m = await checkMonitoring(farmer, 'reload')
  const snapP = farmer.waitForResponse((r) => isGet(r, new RegExp(`/api/v1/stations/${STATION}$`)), { timeout: 20000 })
  await farmer.goto(`${FE}/stations/${STATION}`)
  const snap = await (await snapP).json()
  assert(snap.currentSession.id === activeSession.id && snap.currentSession.status === 'ACTIVE', 'phiên hiện tại bị thay đổi')
  assert(snap.currentSession.startedAt === activeSession.startedAt, 'thời điểm bắt đầu phiên hiện tại bị đổi')
  assert(snap.hasCurrentData === false, 'quan sát lịch sử bị tính là dữ liệu hiện tại')
  const latest = facts.observations.at(-1)
  assert(snap.latestRecord?.detectionId === latest.detectionId, 'latestRecord không theo thời điểm quan sát')
  await farmer.waitForLoadState('networkidle')
  await shot(farmer, '08-h08-station-after-reload.png')
  facts.station = { currentSession: snap.currentSession.code, hasCurrentData: snap.hasCurrentData, latestCount: snap.latestCount, latestRecord: snap.latestRecord?.detectionId }
  return `${m.records} quan sát sau tải lại; phiên hiện tại ${snap.currentSession.code} giữ nguyên, hasCurrentData=false`
})

await browser.close()

// ------------------------------------------------------------------ evidence
const report = {
  suite: 'BE-10A.1 historical demo browser',
  frontend: FE,
  api: API,
  generatedAt: new Date().toISOString(),
  passed: results.filter((r) => r.status === 'PASS').length,
  failed: results.filter((r) => r.status === 'FAIL').length,
  results,
  facts,
  network,
  consoleErrors,
}
const json = JSON.stringify(report, null, 2)
for (const secret of Object.values(PASSWORDS)) if (json.includes(secret)) throw new Error('Bằng chứng chứa mật khẩu — không ghi.')
if (/Bearer\s+[A-Za-z0-9._-]{20,}/.test(json) || /\/images\/v\d+\.[A-Za-z0-9_-]{20,}/.test(json)) throw new Error('Bằng chứng chứa token — không ghi.')
fs.writeFileSync(path.join(RESULTS_DIR, 'be10a1-browser-report.json'), json)
console.log(`\n${report.passed}/${results.length} PASS — ${path.join(RESULTS_DIR, 'be10a1-browser-report.json')}`)
process.exit(report.failed ? 1 : 0)
