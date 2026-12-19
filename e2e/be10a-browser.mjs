#!/usr/bin/env node
/**
 * BE-10A — Kiểm thử trình duyệt cho các bản sửa FIX-01..FIX-04 (chạy SAU be09-browser.mjs và
 * be09-browser-supplement.mjs, trên CÙNG stack kiểm thử cô lập `agriguard-test`).
 *
 *   F01  Trình duyệt gửi `source` cho MỌI box khi xác nhận (MODEL kèm id, MANUAL không id)
 *   F03a Nhật ký thay bẫy: thời điểm trước ảnh mới nhất → lỗi ngay trên form, KHÔNG gửi request
 *   F03b Nhật ký thay bẫy với thời điểm mặc định → phiên cũ đóng, phiên mới "Chưa có dữ liệu",
 *        lịch sử phiên, giám sát, tải lại trang vẫn giữ nguyên
 *   F02  Tải báo cáo cross-origin: JS đọc được Content-Disposition, tên file từ filename*,
 *        tải không xác thực bị từ chối
 *   F04a Hai context A=ADMIN, B=FARMER cùng một thông báo thật: A đọc → B không đổi → B đọc
 *   F04b Cùng trình duyệt: kỹ thuật viên "Đọc tất cả" → đăng xuất → nông dân thấy số chưa đọc của mình
 *
 * Biến môi trường:
 *   AGRIGUARD_E2E_ENV_FILE  bắt buộc — ../bc15102_be/.env.test (APP_ENV=test); mật khẩu demo đọc từ đây
 *   E2E_FRONTEND_URL        mặc định http://127.0.0.1:5173
 *   E2E_API_BASE            mặc định http://127.0.0.1:18100/api/v1
 *   E2E_BE10A_SAMPLE        ảnh mẫu chưa dùng trong phiên hiện tại (mặc định "V1 B01 20260906 05")
 *   E2E_OUT_DIR             mặc định artifacts/be10a
 * Kết quả: <OUT>/test-results/be10a-browser-report.json, ảnh trong <OUT>/screenshots/.
 * Không in/lưu mật khẩu, bearer token hay token ký.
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
const API = (process.env.E2E_API_BASE ?? 'http://127.0.0.1:18100/api/v1').replace(/\/$/, '')
const SAMPLE = process.env.E2E_BE10A_SAMPLE ?? 'V1 B01 20260906 05'
const STATION = '1'
const OUT = process.env.E2E_OUT_DIR ?? path.resolve('artifacts/be10a')
const SHOTS = path.join(OUT, 'screenshots')
const RESULTS_DIR = path.join(OUT, 'test-results')
for (const d of [SHOTS, RESULTS_DIR, path.join(OUT, 'downloads')]) fs.mkdirSync(d, { recursive: true })

const pwModule = process.env.PLAYWRIGHT_MODULE ?? 'playwright'
const { chromium } = await import(pwModule.startsWith('/') ? pathToFileURL(pwModule).href : pwModule)
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {})

const results = []
const facts = {}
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

async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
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

async function logout(page) {
  await page.getByRole('button', { name: 'Đăng xuất' }).first().click()
  await page.waitForURL('**/login', { timeout: 15000 })
}

const unwrap = (j) => (Array.isArray(j) ? j : (j?.data ?? j?.items ?? j))
const isGet = (r, re) => r.request().method() === 'GET' && re.test(new URL(r.url()).pathname)

/** Tải lại trang (hoặc mở URL) và lấy chính phản hồi /notifications + /unread-count mà giao diện nhận. */
async function loadNotifications(page, url) {
  const listP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/notifications$/), { timeout: 20000 })
  const countP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/notifications\/unread-count$/), { timeout: 20000 })
  if (url) await page.goto(url)
  else await page.reload()
  const [list, count] = await Promise.all([listP, countP])
  await page.waitForLoadState('networkidle')
  return { list: unwrap(await list.json()), unread: unwrap(await count.json()).unread }
}
const bellLabel = (page) => page.getByRole('button', { name: /^Thông báo/ }).first().getAttribute('aria-label')

/** Gọi API trong trình duyệt bằng phiên đang đăng nhập; token không rời trình duyệt, không được trả về. */
const browserFetch = (page, url, { auth = true } = {}) =>
  page.evaluate(
    async ({ url, auth }) => {
      const raw = localStorage.getItem('agriguard.auth.session') ?? sessionStorage.getItem('agriguard.auth.session')
      const tok = raw ? JSON.parse(raw).accessToken : ''
      const res = await fetch(url, { headers: auth ? { Authorization: `Bearer ${tok}` } : {} })
      const buf = new Uint8Array(await res.arrayBuffer())
      return {
        status: res.status,
        contentDisposition: res.headers.get('Content-Disposition'),
        requestId: res.headers.get('X-Request-ID'),
        bytes: buf.length,
        bom: buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
      }
    },
    { url, auth },
  )

function fileNameFromDisposition(h) {
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(h ?? '')
  if (star) return decodeURIComponent(star[1].trim())
  return /filename\s*=\s*"?([^";]+)"?/i.exec(h ?? '')?.[1] ?? null
}

// ------------------------------------------------------------------ scenarios
const tech = await newPage('TECHNICIAN')
await login(tech, 'technician')

await step('F01', 'Xác nhận nhận diện: trình duyệt gửi source cho mọi box (ảnh mẫu thật, hiệu chỉnh)', async () => {
  await tech.goto(`${FE}/ai-detection?station=${STATION}`)
  await tech.getByRole('button', { name: new RegExp(SAMPLE) }).first().click()
  await tech.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await tech.getByRole('button', { name: /Xác nhận & lưu kết quả|Lưu kết quả đã hiệu chỉnh/ }).waitFor({ timeout: 180000 })
  await tech.waitForTimeout(1200)
  const raw = Number((await tech.getByTestId('detection-raw-count').innerText()).replace(/\D+/g, ''))
  const detId = (await tech.locator('dt:has-text("Mã kết quả") + dd').first().innerText()).trim()
  assert(raw > 0, 'mô hình không trả box nào — không kiểm được box MODEL')
  await tech.getByRole('button', { name: 'Loại khung nhận diện sai' }).click()
  // Loại một khung mô hình không bị khung khác chồng lên (khung chồng nhau là bình thường với rầy sát nhau).
  let rejectedBox = null
  for (let n = 1; n <= raw && !rejectedBox; n++) {
    const b = tech.getByRole('button', { name: new RegExp(`^Khung ${n}$`) }).last()
    await b.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    if (await b.click({ trial: true, timeout: 1500 }).then(() => true, () => false)) {
      await b.click()
      rejectedBox = n
    }
  }
  assert(rejectedBox, 'không nhấp được khung nào để loại')
  await tech.getByRole('button', { name: 'Vẽ thêm khung bị bỏ sót' }).click()
  const surface = tech.locator('.cursor-crosshair').last()
  const bb = await surface.boundingBox()
  await tech.mouse.move(bb.x + bb.width * 0.02, bb.y + bb.height * 0.02)
  await tech.mouse.down()
  await tech.mouse.move(bb.x + bb.width * 0.07, bb.y + bb.height * 0.05, { steps: 6 })
  await tech.mouse.up()
  await tech.fill('#det-note', 'E2E BE-10A: loại 1 khung, vẽ thêm 1 khung')
  const reqP = tech.waitForRequest((r) => r.method() === 'POST' && /\/detections\/[^/]+\/confirm$/.test(new URL(r.url()).pathname))
  const resP = tech.waitForResponse((r) => r.request().method() === 'POST' && /\/detections\/[^/]+\/confirm$/.test(new URL(r.url()).pathname))
  await tech.getByRole('button', { name: 'Lưu kết quả đã hiệu chỉnh' }).click()
  const [req, res] = await Promise.all([reqP, resP])
  await tech.getByText('Đã lưu vào lịch sử giám sát').waitFor({ timeout: 20000 })
  const body = req.postDataJSON()
  const boxes = body.boxes ?? []
  const bySource = boxes.reduce((m, b) => ({ ...m, [b.source ?? 'MISSING']: (m[b.source ?? 'MISSING'] ?? 0) + 1 }), {})
  const verified = Number((await tech.getByTestId('detection-count').innerText()).replace(/\D+/g, ''))
  const alertShown = (await tech.getByTestId('detection-alert').count()) > 0
  await shot(tech, '01-f01-confirm-adjusted.png')
  assert(res.status() === 200, `confirm trả ${res.status()}`)
  assert(boxes.every((b) => b.source === 'MODEL' || b.source === 'MANUAL'), `box thiếu/sai source: ${JSON.stringify(bySource)}`)
  assert(boxes.filter((b) => b.source === 'MODEL').every((b) => b.id), 'box MODEL thiếu id')
  assert(boxes.filter((b) => b.source === 'MANUAL').every((b) => !b.id), 'box MANUAL mang id')
  assert(bySource.MODEL === raw && bySource.MANUAL === 1, `kỳ vọng ${raw} MODEL + 1 MANUAL, nhận ${JSON.stringify(bySource)}`)
  assert(verified === raw - 1 + 1, `verifiedCount=${verified}, kỳ vọng ${raw}`)
  facts.detection = { detectionId: detId, sample: SAMPLE, station: STATION, rawCount: raw, verifiedCount: verified, decision: body.decision, boxesBySource: bySource, rejectedModelBoxes: boxes.filter((b) => b.rejected).length, alertShown, requestId: res.headers()['x-request-id'] }
  return `detection=${detId} raw=${raw} → verified=${verified}; body boxes ${JSON.stringify(bySource)}; alert=${alertShown}`
})

async function readSnapshot(page) {
  const respP = page.waitForResponse((r) => isGet(r, new RegExp(`/api/v1/stations/${STATION}$`)), { timeout: 20000 })
  await page.goto(`${FE}/stations/${STATION}`)
  const snap = unwrap(await (await respP).json())
  await page.getByText('Phiên bẫy hiện tại').first().waitFor()
  await page.waitForLoadState('networkidle')
  return snap
}

async function openTrapJournal(page) {
  await page.getByRole('button', { name: 'Ghi nhật ký thay bẫy' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Thêm nhật ký canh tác').waitFor()
  await page.waitForTimeout(800) // chờ truy vấn trạm của form (dùng để kiểm thời điểm phía client)
  return dialog
}

const localInput = (d) => {
  const p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
  return p.replace(' ', 'T')
}

await step('F03a', 'Nhật ký thay bẫy: thời điểm trước ảnh mới nhất bị chặn trên form, không gửi request', async () => {
  const snap = await readSnapshot(tech)
  facts.trapBefore = {
    sessionId: snap.currentSession?.id,
    sessionCode: snap.currentSession?.code,
    startedAt: snap.currentSession?.startedAt,
    latestImageCapturedAt: snap.latestImage?.capturedAt,
    latestImageSessionId: snap.latestImage?.trapSessionId,
    latestCount: snap.latestCount,
    hasCurrentData: snap.hasCurrentData,
  }
  assert(snap.currentSession?.status === 'ACTIVE', 'trạm không có phiên ACTIVE')
  assert(String(snap.latestImage?.trapSessionId) === String(snap.currentSession.id), 'ảnh mới nhất không thuộc phiên hiện tại')
  assert(snap.hasCurrentData === true, 'phiên hiện tại chưa có quan sát đã xác minh')
  const dialog = await openTrapJournal(tech)
  const before = network.filter((n) => n.method === 'POST' && /\/journals$/.test(n.path)).length
  const tooEarly = new Date(new Date(snap.latestImage.capturedAt).getTime() - 2 * 60_000)
  await tech.fill('#j-at', localInput(tooEarly))
  await dialog.getByRole('button', { name: 'Lưu nhật ký' }).click()
  const msg = dialog.getByText(/^Phải sau (ảnh mới nhất|thời điểm bắt đầu)/)
  await msg.waitFor({ timeout: 5000 })
  const text = (await msg.innerText()).trim()
  await tech.waitForTimeout(800)
  await shot(tech, '02-f03-journal-too-early.png')
  const after = network.filter((n) => n.method === 'POST' && /\/journals$/.test(n.path)).length
  assert(after === before, 'form vẫn gửi POST /journals')
  await dialog.getByRole('button', { name: 'Hủy' }).click()
  return `chặn với "${text}"; 0 request gửi đi`
})

await step('F03b', 'Nhật ký thay bẫy (thời điểm mặc định) → phiên mới, lịch sử phiên, giám sát, tải lại', async () => {
  const before = facts.trapBefore
  await readSnapshot(tech)
  const dialog = await openTrapJournal(tech)
  const defaultValue = await tech.inputValue('#j-at')
  const reqP = tech.waitForRequest((r) => r.method() === 'POST' && /\/api\/v1\/journals$/.test(new URL(r.url()).pathname))
  const resP = tech.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/v1\/journals$/.test(new URL(r.url()).pathname))
  const clickedAt = Date.now()
  await dialog.getByRole('button', { name: 'Lưu nhật ký' }).click()
  const [req, res] = await Promise.all([reqP, resP])
  const sent = req.postDataJSON()
  const journal = unwrap(await res.json())
  assert(res.status() === 201, `POST /journals trả ${res.status()} (${res.headers()['x-request-id']})`)
  await tech.getByText('Đã ghi nhận thay bẫy và tạo phiên bẫy mới').first().waitFor({ timeout: 15000 })
  const performedMs = new Date(sent.performedAt).getTime()
  assert(Math.abs(performedMs - clickedAt) < 5000, 'performedAt không phải thời điểm bấm Lưu')
  assert(performedMs > new Date(before.latestImageCapturedAt).getTime(), 'performedAt không sau ảnh mới nhất')

  // Chi tiết trạm: phiên mới, "Chưa có dữ liệu"
  const snap = await readSnapshot(tech)
  const countCard = tech.getByText('Số rầy trên tấm bẫy hiện tại', { exact: true }).locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]')
  const cardText = (await countCard.innerText()).replace(/\s+/g, ' ')
  await shot(tech, '03-f03-station-after-journal.png')
  assert(snap.currentSession?.status === 'ACTIVE' && String(snap.currentSession.id) !== String(before.sessionId), 'chưa có phiên ACTIVE mới')
  assert(new Date(snap.currentSession.startedAt).getTime() === performedMs, 'phiên mới không bắt đầu đúng thời điểm nhật ký')
  assert(snap.hasCurrentData === false, 'hasCurrentData phải là false sau thay bẫy')
  assert(/Chưa có dữ liệu/.test(cardText), `thẻ số rầy hiện tại: "${cardText}"`)
  assert(!/\b0 con\b/.test(cardText), 'hiển thị 0 thay cho "Chưa có dữ liệu"')

  // Lịch sử phiên bẫy
  const sessP = tech.waitForResponse((r) => isGet(r, new RegExp(`/api/v1/stations/${STATION}/trap-sessions`)), { timeout: 20000 })
  await tech.getByRole('tab', { name: 'Lịch sử thay bẫy' }).click()
  const sessions = unwrap(await (await sessP).json())
  await tech.getByText('Lịch sử thay bẫy (phiên sử dụng bẫy)').waitFor()
  await tech.waitForLoadState('networkidle')
  await shot(tech, '04-f03-trap-sessions.png')
  const s = (x) => x.session ?? x
  const active = sessions.filter((x) => s(x).status === 'ACTIVE')
  const old = sessions.map(s).find((x) => String(x.id) === String(before.sessionId))
  assert(active.length === 1, `số phiên ACTIVE = ${active.length}`)
  assert(old?.status === 'CLOSED', `phiên cũ ${old?.status}`)
  assert(new Date(old.endedAt).getTime() === performedMs, 'endedAt phiên cũ ≠ thời điểm nhật ký')
  const badges = await tech.getByText('Đang sử dụng', { exact: true }).count()

  // Giám sát
  await tech.goto(`${FE}/monitoring`)
  await tech.waitForLoadState('networkidle')
  await tech.waitForTimeout(800)
  const noCurrent = await tech.getByText(/chưa có dữ liệu hiện tại/).count()
  await shot(tech, '05-f03-monitoring.png')
  assert(noCurrent >= 1, 'giám sát không hiển thị "chưa có dữ liệu hiện tại" cho lô của trạm')

  // Tải lại: nhật ký và phiên mới vẫn còn
  await tech.goto(`${FE}/journals`)
  await tech.getByText(journal.code).first().waitFor({ timeout: 15000 })
  await tech.reload()
  await tech.getByText(journal.code).first().waitFor({ timeout: 15000 })
  await shot(tech, '06-f03-journals-after-reload.png')
  const snap2 = await readSnapshot(tech)
  await tech.reload()
  await tech.getByText(snap2.currentSession.code).first().waitFor({ timeout: 15000 })
  assert(String(snap2.currentSession.id) === String(snap.currentSession.id), 'phiên ACTIVE đổi sau khi tải lại')

  facts.trapAfter = {
    journalId: journal.id,
    journalCode: journal.code,
    defaultInputValue: defaultValue,
    performedAtSent: sent.performedAt,
    performedAtSource: 'browser clock at submit (Date.now)',
    newSessionId: snap.currentSession.id,
    newSessionCode: snap.currentSession.code,
    newSessionStartedAt: snap.currentSession.startedAt,
    oldSessionEndedAt: old.endedAt,
    hasCurrentData: snap.hasCurrentData,
    activeBadges: badges,
    requestId: res.headers()['x-request-id'],
  }
  return `journal ${journal.code}; ${before.sessionCode} CLOSED → ${snap.currentSession.code} ACTIVE; startedAt = endedAt = performedAt; "Chưa có dữ liệu"; giám sát + tải lại OK`
})

const admin = await newPage('ADMIN')
await login(admin, 'admin')

await step('F02', 'Tải báo cáo cross-origin: đọc được Content-Disposition, tên file filename*, không xác thực bị từ chối', async () => {
  await admin.goto(FE + '/reports')
  await admin.getByText('Bản xem trước (chưa lưu)').waitFor({ timeout: 20000 })
  const createP = admin.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/v1\/reports$/.test(new URL(r.url()).pathname))
  await admin.getByRole('button', { name: 'Tạo & lưu' }).click()
  const created = unwrap(await (await createP).json())
  const report = created.report ?? created
  await admin.getByText(/Báo cáo đã lưu /).first().waitFor({ timeout: 20000 })
  const dlRespP = admin.waitForResponse((r) => r.request().method() === 'GET' && /\/reports\/[^/]+\/download$/.test(new URL(r.url()).pathname))
  const [dl, dlResp] = await Promise.all([admin.waitForEvent('download', { timeout: 20000 }), dlRespP, admin.getByRole('button', { name: 'Tải CSV' }).click()])
  const header = dlResp.headers()['content-disposition']
  const name = dl.suggestedFilename()
  const target = path.join(OUT, 'downloads', name)
  await dl.saveAs(target)
  const buf = fs.readFileSync(target)
  await shot(admin, '07-f02-report-download.png')
  const url = `${API}/reports/${report.id}/download`
  const js = await browserFetch(admin, url)
  const anon = await browserFetch(admin, url, { auth: false })
  const metaName = report.file?.fileName ?? null
  const expected = fileNameFromDisposition(js.contentDisposition)
  assert(js.status === 200 && js.contentDisposition, `JS không đọc được Content-Disposition (status ${js.status})`)
  assert(/filename\*=UTF-8''/i.test(js.contentDisposition), 'thiếu filename*=UTF-8')
  assert(name === expected, `tên tải về "${name}" ≠ tên trong header "${expected}"`)
  assert(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, 'CSV không có UTF-8 BOM')
  assert(anon.status === 401, `tải không xác thực trả ${anon.status}`)
  facts.report = { reportId: report.id, code: report.code, header, jsReadableHeader: true, suggestedFilename: name, metadataFileName: metaName, bytes: buf.length, utf8Bom: true, anonymousStatus: anon.status, requestId: js.requestId }
  return `${name} (${buf.length} B, BOM) — header đọc được qua CORS; không xác thực → 401`
})

const farmer = await newPage('FARMER')
await login(farmer, 'farmer')

await step('F04a', 'Thông báo: A (ADMIN) đọc không ảnh hưởng B (FARMER) trên hai context', async () => {
  // Sự kiện nghiệp vụ thật: kỹ thuật viên giao người phụ trách cho một cảnh báo đang mở (ALT-05 → thông báo).
  const listP = tech.waitForResponse((r) => isGet(r, /\/api\/v1\/alerts$/), { timeout: 20000 })
  await tech.goto(FE + '/alerts')
  const alerts = unwrap(await (await listP).json())
  const open = alerts.find((a) => a.status !== 'RESOLVED')
  assert(open, 'không có cảnh báo đang mở để tạo sự kiện giao việc')
  await tech.goto(`${FE}/alerts/${open.id}`)
  await tech.getByText('Thông tin cảnh báo').waitFor()
  await tech.waitForLoadState('networkidle')
  await tech.getByRole('combobox', { name: 'Người phụ trách' }).click()
  const assignP = tech.waitForResponse((r) => r.request().method() === 'POST' && /\/alerts\/[^/]+\/assign$/.test(new URL(r.url()).pathname))
  await tech.locator('[role=option][aria-selected=false]').first().click()
  const assignRes = await assignP
  assert(assignRes.ok(), `giao việc trả ${assignRes.status()}`)
  await tech.waitForLoadState('networkidle')
  await shot(tech, '08a-f04-alert-assigned.png')
  const link = `/alerts/${open.id}`

  const a0 = await loadNotifications(admin, FE + '/dashboard')
  const b0 = await loadNotifications(farmer, FE + '/dashboard')
  const bUnread = new Set(b0.list.filter((n) => !n.read).map((n) => String(n.id)))
  const target = a0.list.find((n) => !n.read && bUnread.has(String(n.id)) && n.link === link && /giao xử lý/.test(n.title))
  assert(target, 'không thấy thông báo giao việc chưa đọc chung cho A và B')
  const sameTitleBefore = a0.list.slice(0, a0.list.indexOf(target)).filter((n) => n.title === target.title).length
  await admin.getByRole('button', { name: /^Thông báo/ }).first().click()
  const pop = admin.getByRole('dialog')
  await pop.getByText('Đọc tất cả').waitFor()
  await shot(admin, '08-f04-admin-bell-before.png')
  const readP = admin.waitForResponse((r) => r.request().method() === 'POST' && /\/notifications\/[^/]+\/read$/.test(new URL(r.url()).pathname))
  await pop.getByRole('button').filter({ hasText: target.title }).nth(sameTitleBefore).click()
  const readRes = await readP
  const readId = new URL(readRes.url()).pathname.split('/').at(-2)
  assert(readRes.ok(), `mark read trả ${readRes.status()}`)
  assert(readId === String(target.id), `đánh dấu nhầm thông báo ${readId}`)

  const a1 = await loadNotifications(admin, FE + '/dashboard')
  const b1 = await loadNotifications(farmer)
  const aLabel = await bellLabel(admin)
  const bLabel = await bellLabel(farmer)
  await shot(admin, '09-f04-admin-after-read.png')
  await shot(farmer, '10-f04-farmer-unaffected.png')
  const find = (l) => l.find((n) => String(n.id) === String(target.id))
  assert(find(a1.list)?.read === true, 'A: thông báo chưa thành đã đọc')
  assert(a1.unread === a0.unread - 1, `A unread ${a0.unread} → ${a1.unread}`)
  assert(find(b1.list)?.read === false, 'B bị ảnh hưởng: thông báo thành đã đọc')
  assert(b1.unread === b0.unread, `B unread ${b0.unread} → ${b1.unread}`)

  // B tự đọc
  await farmer.getByRole('button', { name: /^Thông báo/ }).first().click()
  const popB = farmer.getByRole('dialog')
  await popB.getByText('Đọc tất cả').waitFor()
  const sameTitleB = b1.list.slice(0, b1.list.indexOf(find(b1.list))).filter((n) => n.title === target.title).length
  const readPB = farmer.waitForResponse((r) => r.request().method() === 'POST' && /\/notifications\/[^/]+\/read$/.test(new URL(r.url()).pathname))
  await popB.getByRole('button').filter({ hasText: target.title }).nth(sameTitleB).click()
  const readResB = await readPB
  assert(new URL(readResB.url()).pathname.split('/').at(-2) === String(target.id), 'B đánh dấu nhầm thông báo')
  const b2 = await loadNotifications(farmer, FE + '/dashboard')
  const a2 = await loadNotifications(admin)
  await shot(farmer, '11-f04-farmer-after-read.png')
  assert(find(b2.list)?.read === true && b2.unread === b1.unread - 1, `B sau khi đọc: read=${find(b2.list)?.read} unread ${b1.unread}→${b2.unread}`)
  assert(find(a2.list)?.read === true && a2.unread === a1.unread, 'A thay đổi khi B đọc')
  facts.notification = {
    sourceEvent: { action: 'ALERT_ASSIGNED', alertId: open.id, alertCode: open.code, actor: 'technician', requestId: assignRes.headers()['x-request-id'] },
    notificationId: target.id,
    kind: target.kind,
    title: target.title,
    link: target.link,
    unread: { adminBefore: a0.unread, adminAfterRead: a1.unread, farmerWhileAdminRead: b1.unread, farmerAfterRead: b2.unread, adminAfterFarmerRead: a2.unread },
    bellLabels: { admin: aLabel, farmer: bLabel },
  }
  return `thông báo ${target.id} (${target.kind}): A ${a0.unread}→${a1.unread}, B giữ ${b1.unread} → B đọc ${b2.unread}; A giữ ${a2.unread}`
})

await step('F04b', 'Cùng trình duyệt: "Đọc tất cả" của kỹ thuật viên không ảnh hưởng nông dân đăng nhập sau', async () => {
  const fRef = await loadNotifications(farmer, FE + '/dashboard')
  const t0 = await loadNotifications(tech, FE + '/dashboard')
  let t1 = t0
  if (t0.unread > 0) {
    await tech.getByRole('button', { name: /^Thông báo/ }).first().click()
    const allP = tech.waitForResponse((r) => r.request().method() === 'POST' && /\/notifications\/read-all$/.test(new URL(r.url()).pathname))
    await tech.getByRole('dialog').getByRole('button', { name: /Đọc tất cả/ }).click()
    assert((await allP).ok(), 'read-all thất bại')
    t1 = await loadNotifications(tech)
  }
  await shot(tech, '12-f04-tech-read-all.png')
  assert(t1.unread === 0, `kỹ thuật viên còn ${t1.unread} chưa đọc`)
  await logout(tech)
  const f = await loadNotificationsAfterLogin(tech, 'farmer')
  const label = await bellLabel(tech)
  await shot(tech, '13-f04-same-browser-farmer.png')
  assert(f.unread === fRef.unread, `nông dân (cùng trình duyệt) unread ${f.unread} ≠ ${fRef.unread}`)
  const shownUnread = Number(/\((\d+) chưa đọc\)/.exec(label ?? '')?.[1] ?? 0)
  assert(shownUnread === f.unread, `chuông hiển thị ${shownUnread} ≠ máy chủ ${f.unread}`)
  facts.sameBrowser = { technicianUnreadBefore: t0.unread, technicianUnreadAfterReadAll: t1.unread, farmerUnreadSeparateContext: fRef.unread, farmerUnreadSameBrowser: f.unread, bellLabel: label }
  return `kỹ thuật viên ${t0.unread}→0; cùng trình duyệt đăng nhập nông dân: ${f.unread} chưa đọc (= context riêng ${fRef.unread}); chuông "${label}"`
})

async function loadNotificationsAfterLogin(page, role) {
  const listP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/notifications$/), { timeout: 20000 })
  const countP = page.waitForResponse((r) => isGet(r, /\/api\/v1\/notifications\/unread-count$/), { timeout: 20000 })
  await login(page, role)
  const [list, count] = await Promise.all([listP, countP])
  await page.waitForLoadState('networkidle')
  return { list: unwrap(await list.json()), unread: unwrap(await count.json()).unread }
}

await browser.close()

// ------------------------------------------------------------------ evidence
const out = { generatedAt: new Date().toISOString(), frontend: FE, api: API, results, facts, consoleErrors, network }
const s = JSON.stringify(out, null, 2)
for (const pw of Object.values(PASSWORDS)) if (pw && s.includes(pw)) throw new Error('Phát hiện mật khẩu trong bằng chứng — dừng.')
if (/Bearer\s+[A-Za-z0-9]|accessToken/.test(s)) throw new Error('Phát hiện token trong bằng chứng — dừng.')
fs.writeFileSync(path.join(RESULTS_DIR, 'be10a-browser-report.json'), s)
const failed = results.filter((r) => r.status !== 'PASS').length
console.log(`\nBE-10A browser: ${results.length - failed}/${results.length} PASS · console errors: ${consoleErrors.length} · network: ${network.length}`)
process.exit(failed ? 1 : 0)
