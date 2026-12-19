# Kiểm thử trình duyệt và hợp đồng API (BE-09, BE-10A)

Các kịch bản chạy trên **stack kiểm thử cô lập** `agriguard-test`:
- PostgreSQL ở cổng 25432, MinIO ở cổng 29000.
- Backend có AI ở cổng 18100.

Không bao giờ chạy trên CSDL dev, vì các kịch bản tạo dữ liệu nghiệp vụ và lệnh `reset` xóa sạch DB test.

## Yêu cầu

- Node ≥ 20. Chạy `npm ci`, lệnh này cài `playwright@1.55.1` (devDependency, ghim chính xác).
- Tải trình duyệt một lần: `npx playwright install chromium-headless-shell`, dùng bản Chromium khớp Playwright 1.55.1.
- Backend `bc15102_be` với `uv`. Container test phải đang chạy (`agriguard-test-postgres-1`, `agriguard-test-minio-1`).
- `../bc15102_be/.env.test` có `APP_ENV=test` và các biến `DEMO_ADMIN_PASSWORD`, `DEMO_FARMER_PASSWORD`, `DEMO_TECHNICIAN_PASSWORD`.
  - Mật khẩu chỉ được đọc lúc chạy, không in ra và không ghi vào bằng chứng.
  - Script dừng nếu phát hiện mật khẩu hoặc token trong file kết quả.

## Chạy

```bash
# 1) bc15102_be — dữ liệu sạch (từ chối nếu APP_ENV != test hoặc tên DB không chứa "test")
uv run python -m tests.browser_stack reset
uv run python -m tests.browser_stack seed
uv run python -m tests.browser_stack samples
uv run python -m tests.browser_stack serve 18100        # giữ terminal này

# 2) bc15102_fe — Vite trỏ tới backend kiểm thử (terminal khác)
VITE_API_MODE=http VITE_API_BASE_URL=http://127.0.0.1:18100/api/v1 \
  npx vite --host 127.0.0.1 --port 5173 --strictPort

# 3) bc15102_fe — theo đúng thứ tự (terminal khác)
export AGRIGUARD_E2E_ENV_FILE=../bc15102_be/.env.test
export E2E_API_BASE=http://127.0.0.1:18100/api/v1
E2E_OUT_DIR=artifacts/be10a/test-results/be09-rerun npm run e2e:browser      # 13 kịch bản BE-09
E2E_OUT_DIR=artifacts/be10a/test-results/be09-rerun npm run e2e:supplement   # S-01..S-04
E2E_OUT_DIR=artifacts/be10a/test-results/be09-rerun npm run e2e:api          # hợp đồng API
E2E_OUT_DIR=artifacts/be10a npm run e2e:be10a                                # F01..F04b (BE-10A)
```

**Lưu ý:**
- `e2e:browser` cần DB vừa seed. Nếu chạy lại, phải `reset` + `seed` trước.
- `e2e:be10a` chạy **sau** ba bộ trên.
- Bỏ `E2E_OUT_DIR` thì bộ BE-09 ghi vào `artifacts/be09`, tức ghi đè bằng chứng BE-09.

## Kịch bản BE-10A (`be10a-browser.mjs`)

| ID | Nội dung |
|---|---|
| F01 | Ảnh mẫu thật → loại 1 box và vẽ 1 box. Body xác nhận phải có `source` cho mọi box (MODEL kèm `id`, MANUAL không `id`) |
| F03a | Nhật ký thay bẫy với thời điểm quá sớm → form báo lỗi, không gửi request |
| F03b | Nhật ký thay bẫy với thời điểm mặc định. Kiểm tra: phiên cũ CLOSED; phiên mới ACTIVE với `startedAt` = `endedAt` = `performedAt`; "Chưa có dữ liệu"; lịch sử phiên; giám sát; dữ liệu còn sau khi tải lại |
| F02 | Tải báo cáo cross-origin. Kiểm tra: JS đọc được `Content-Disposition`; tên tệp = `filename*`; có UTF-8 BOM; tải ẩn danh → 401 |
| F04a | Kỹ thuật viên giao người phụ trách (sự kiện thật) → thông báo. ADMIN và FARMER ở 2 context riêng: A đọc thì B không đổi, rồi B đọc |
| F04b | Cùng một trình duyệt: kỹ thuật viên "Đọc tất cả" → đăng xuất → nông dân đăng nhập và thấy đúng số chưa đọc của mình |

Biến tùy chọn:
- `E2E_FRONTEND_URL`, mặc định `http://127.0.0.1:5173`.
- `E2E_BE10A_SAMPLE`, mặc định `V1 B01 20260906 05`. Phải là ảnh chưa dùng trong phiên hiện tại.
- `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE`: chỉ dùng khi cần ghi đè.

Kết quả ghi vào:
- `<OUT>/test-results/be10a-browser-report.json`.
- `<OUT>/screenshots/`. Khi lỗi có thêm ảnh `fail-<ID>-<ctx>.png`.

Bằng chứng PostgreSQL (chỉ đọc) lấy bằng `psql` trong container test: `artifacts/be10a/database-evidence/`.

## Kịch bản BE-10A.1 (`be10a1-browser.mjs`) — quan sát lịch sử DEMO

H01–H08: nhãn "Thời điểm quan sát" + "Chế độ DEMO" → ảnh mẫu ngày quá khứ D1 (bấm đúp → 1 request) → cùng ảnh ngày D2 → tải ảnh lên ngày D3 từ trình duyệt múi giờ America/New_York (vẫn hiểu là giờ Việt Nam) → thời điểm tương lai bị chặn trên form → giám sát/trend đúng ngày và có thẻ DEMO → báo cáo + CSV có ghi chú DEMO → tải lại trang, dữ liệu còn và phiên hiện tại không đổi.

```bash
# bc15102_be
uv run python -m tests.browser_stack reset && uv run python -m tests.browser_stack seed && uv run python -m tests.browser_stack samples
uv run python -m tests.browser_stack serve 18100 --historical-demo
# bc15102_fe — build bundle chế độ API vào thư mục tạm rồi phục vụ ở 4173
# (dùng vite preview vì Vite không cho chạy dev server thứ hai trong cùng thư mục)
VITE_API_MODE=http VITE_API_BASE_URL=http://127.0.0.1:18100/api/v1 npx vite build --outDir <thư mục tạm>
npx vite preview --outDir <thư mục tạm> --host 127.0.0.1 --port 4173 --strictPort
AGRIGUARD_E2E_ENV_FILE=../bc15102_be/.env.test node e2e/be10a1-browser.mjs
```

Biến: `E2E_FRONTEND_URL` (mặc định `http://127.0.0.1:4173`), `E2E_API_BASE` (mặc định `http://127.0.0.1:18100/api/v1`), `E2E_OUT_DIR` (mặc định `artifacts/be10a1`). Kết quả: `<OUT>/test-results/be10a1-browser-report.json`, ảnh chụp ở `screenshots/`, CSV ở `downloads/`. Trước khi ghi, script quét để bảo đảm bằng chứng không chứa mật khẩu.
