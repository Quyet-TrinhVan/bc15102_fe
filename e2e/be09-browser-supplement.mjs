#!/usr/bin/env node
/**
 * BE-09 — Kịch bản trình duyệt bổ sung (chạy sau be09-browser.mjs, cùng stack kiểm thử cô lập).
 *
 *   S-01 Lớp phủ box khớp ảnh ở nhiều kích thước cửa sổ + xem "Ảnh máy chủ vẽ" (annotated)
 *   S-02 Xác minh REJECTED ("Ảnh không hợp lệ") — không tính vào thống kê
 *   S-03 Bảo trì qua giao diện (kỹ thuật viên): ghi nhận → hiện trong lịch sử
 *   S-04 Cô lập cache giữa tài khoản trong CÙNG trình duyệt: đăng xuất kỹ thuật viên → đăng nhập nông dân
 *
 * Biến môi trường giống be09-browser.mjs. Kết quả: artifacts/be09/browser-supplement-report.json,
 * ảnh 21–25 trong artifacts/be09/screenshots/. Không in/lưu mật khẩu hay token.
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
const PASSWORDS = { farmer: envVals.DEMO_FARMER_PASSWORD, technician: envVals.DEMO_TECHNICIAN_PASSWORD }

const FE = process.env.E2E_FRONTEND_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.E2E_OUT_DIR ?? path.resolve('artifacts/be09')
const SHOTS = path.join(OUT, 'screenshots')
fs.mkdirSync(SHOTS, { recursive: true })
const pwModule = process.env.PLAYWRIGHT_MODULE ?? 'playwright'
const { chromium } = await import(pwModule.startsWith('/') ? pathToFileURL(pwModule).href : pwModule)
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {})

const results = []
const consoleErrors = []
const network = []
async function step(id, title, fn) {
  const t = Date.now()
  try {
    const detail = (await fn()) ?? ''
    results.push({ id, title, status: 'PASS', ms: Date.now() - t, detail })
    console.log(`PASS ${id} ${title} — ${detail}`)
  } catch (e) {
    results.push({ id, title, status: 'FAIL', ms: Date.now() - t, detail: String(e.message).split('\n')[0] })
    console.log(`FAIL ${id} ${title}: ${String(e.message).split('\n')[0]}`)
  }
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name), fullPage: true })

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
const page = await ctx.newPage()
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)))
page.on('pageerror', (e) => consoleErrors.push('[pageerror] ' + e.message.slice(0, 200)))
page.on('response', (r) => {
  if (!/\/api\/v1\//.test(r.url()) || /\/images\//.test(r.url())) return
  network.push({ method: r.request().method(), path: new URL(r.url()).pathname, status: r.status(), requestId: r.headers()['x-request-id'] ?? null })
})

async function login(role) {
  await page.goto(FE + '/login')
  await page.fill('#identifier', `${role}@agriguard.demo`)
  await page.fill('#password', PASSWORDS[role])
  await page.click('button[type=submit]')
  await page.waitForURL('**/dashboard', { timeout: 20000 })
}

async function analyzeSample(name) {
  await page.goto(FE + '/ai-detection?station=1')
  await page.getByRole('button', { name: new RegExp(name) }).first().click()
  await page.getByRole('button', { name: 'Phân tích bằng AI' }).click()
  await page.getByRole('button', { name: /Xác nhận & lưu kết quả|Lưu kết quả đã hiệu chỉnh/ }).waitFor({ timeout: 180000 })
  await page.waitForTimeout(1200)
}

/** Mọi box phải nằm trong khung ảnh đang hiển thị (sai lệch ≤ 1.5 px). */
async function boxesInsideImage() {
  // So mỗi box với chính ảnh trong cùng khung lớp phủ của nó (không phải ảnh xem trước ở bước 2).
  return page.getByRole('button', { name: /^Khung \d+/ }).evaluateAll((els) => {
    const tol = 1.5
    let outside = 0
    let frameWidth = 0
    for (const e of els) {
      let c = e.parentElement
      while (c && !c.querySelector(':scope > img')) c = c.parentElement
      const f = c?.querySelector(':scope > img')?.getBoundingClientRect()
      if (!f) { outside++; continue }
      frameWidth = Math.max(frameWidth, Math.round(f.width))
      const r = e.getBoundingClientRect()
      if (r.left < f.left - tol || r.top < f.top - tol || r.right > f.right + tol || r.bottom > f.bottom + tol) outside++
    }
    return { frameWidth, boxes: els.length, outside }
  })
}

await login('technician')

await step('S-01', 'Lớp phủ box khớp ảnh khi đổi kích thước + xem ảnh máy chủ vẽ', async () => {
  await analyzeSample(process.env.E2E_SUPPLEMENT_SAMPLE ?? 'V1 B01 20260906 07')
  const wide = await boxesInsideImage()
  await shot(page, '21-boxes-1440.png')
  await page.setViewportSize({ width: 820, height: 1000 })
  await page.waitForTimeout(600)
  const narrow = await boxesInsideImage()
  await shot(page, '22-boxes-820.png')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Kết quả', exact: true }).click()
  await page.getByRole('button', { name: 'Phóng to' }).click()
  await page.waitForTimeout(600)
  const zoomed = await boxesInsideImage()
  await shot(page, '22b-boxes-zoom.png')
  if (zoomed.outside) throw new Error(`box lệch khi phóng to: ${zoomed.outside}`)
  if (zoomed.frameWidth < wide.frameWidth * 1.5) throw new Error('phóng to không làm ảnh lớn hơn đáng kể')
  if (wide.boxes === 0) throw new Error('model không trả box nào — không kiểm được lớp phủ')
  if (wide.outside || narrow.outside) throw new Error(`box ra ngoài ảnh: ${wide.outside}/${narrow.outside}`)
  if (narrow.frameWidth === wide.frameWidth) throw new Error('kích thước ảnh không đổi — phép thử đổi cỡ không có ý nghĩa')
  await page.getByRole('button', { name: 'Ảnh máy chủ vẽ' }).click()
  await page.waitForFunction(() => [...document.images].some((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 300), null, { timeout: 15000 })
  await page.waitForTimeout(800) // chờ hiệu ứng hiện dần (transition-opacity) kết thúc
  const annotatedBoxes = await page.getByRole('button', { name: /^Khung \d+/ }).count()
  await shot(page, '23-annotated-view.png')
  return `${wide.boxes} box; khung ảnh ${wide.frameWidth}px (1440) → ${narrow.frameWidth}px (820) → ${zoomed.frameWidth}px (Kết quả + phóng to), 0 box lệch; ảnh máy chủ vẽ tải OK (lớp phủ client: ${annotatedBoxes})`
})

await step('S-02', 'Xác minh REJECTED: ảnh không hợp lệ, không tính thống kê', async () => {
  // dùng lại kết quả nháp ở S-01
  await page.getByRole('button', { name: /Ảnh không hợp lệ/ }).click()
  await page.getByText('Đã đánh dấu ảnh không hợp lệ').first().waitFor({ timeout: 20000 })
  const count = (await page.getByTestId('detection-count').innerText()).trim()
  const detId = (await page.locator('dt:has-text("Mã kết quả") + dd').first().innerText()).trim()
  await shot(page, '24-detection-rejected.png')
  if (count !== '—') throw new Error(`số đếm sau REJECTED phải là "—", nhận "${count}"`)
  const confirm = network.filter((n) => n.method === 'POST' && /\/confirm$/.test(n.path)).pop()
  return `detection=${detId}, confirm ${confirm?.status}, số đếm hiển thị "—"`
})

await step('S-03', 'Bảo trì qua giao diện (kỹ thuật viên)', async () => {
  await page.goto(FE + '/stations/1')
  await page.getByRole('tab', { name: 'Bảo trì' }).click()
  await page.getByRole('button', { name: 'Ghi nhận bảo trì' }).click()
  await page.fill('#m-title', 'Vệ sinh ống kính (kiểm thử BE-09)')
  await page.fill('#m-desc', 'Lau ống kính camera, kiểm tra giá đỡ.')
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu' }).click()
  await page.getByText('Vệ sinh ống kính (kiểm thử BE-09)').first().waitFor({ timeout: 15000 })
  await shot(page, '25-maintenance.png')
  const post = network.filter((n) => n.method === 'POST' && /\/maintenance$/.test(n.path)).pop()
  return `POST /stations/1/maintenance ${post?.status}; hiển thị trong lịch sử`
})

await step('S-04', 'Cô lập cache giữa tài khoản trong cùng trình duyệt', async () => {
  await page.goto(FE + '/stations/2')
  await page.getByText('Phiên bẫy hiện tại').first().waitFor()
  await page.waitForLoadState('networkidle')
  const techHasReplace = await page.getByRole('button', { name: 'Thay tấm bẫy' }).count()
  await page.getByRole('button', { name: 'Đăng xuất' }).first().click()
  await page.waitForURL('**/login', { timeout: 15000 })
  const stored = await page.evaluate(() => !!(localStorage.getItem('agriguard.auth.session') || sessionStorage.getItem('agriguard.auth.session')))
  await login('farmer')
  const meCalls = network.filter((n) => /\/auth\/me$/.test(n.path)).length
  await page.goto(FE + '/stations/2')
  await page.getByText('Phiên bẫy hiện tại').first().waitFor()
  await page.waitForLoadState('networkidle')
  const farmerHasReplace = await page.getByRole('button', { name: 'Thay tấm bẫy' }).count()
  if (stored) throw new Error('phiên cũ còn trong storage sau đăng xuất')
  if (!techHasReplace) throw new Error('kỹ thuật viên không thấy nút Thay tấm bẫy')
  if (farmerHasReplace) throw new Error('nông dân vẫn thấy nút của kỹ thuật viên (cache/quyền cũ)')
  return `kỹ thuật viên thấy "Thay tấm bẫy" (${techHasReplace}); sau đăng xuất storage trống; nông dân không thấy (0); /auth/me gọi ${meCalls} lần`
})

await browser.close()
const out = { generatedAt: new Date().toISOString(), frontend: FE, results, consoleErrors, network }
const s = JSON.stringify(out, null, 2)
for (const pw of Object.values(PASSWORDS)) if (pw && s.includes(pw)) throw new Error('Phát hiện mật khẩu trong bằng chứng — dừng.')
fs.writeFileSync(path.join(OUT, 'browser-supplement-report.json'), s)
const failed = results.filter((r) => r.status !== 'PASS').length
console.log(`Supplement: ${results.length - failed}/${results.length} PASS; console errors: ${consoleErrors.length}`)
process.exit(failed ? 1 : 0)
