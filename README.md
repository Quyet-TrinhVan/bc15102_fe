# AgriGuard AI — Frontend

Ứng dụng web giám sát **rầy chổng cánh (_Diaphorina citri_)** trên vườn cam bằng trạm bẫy dính, camera và nhận diện AI.

Từ BE-09, frontend chạy mặc định ở **chế độ API (`VITE_API_MODE=http`)** với backend thật `bc15102_be`:

- FastAPI
- PostgreSQL
- MinIO
- mô hình YOLO26n thật, chạy suy luận trên máy chủ

Backend quyết định hợp đồng API, xác thực, phân quyền và quy tắc nghiệp vụ; frontend quyết định giao diện. Khi backend lỗi, giao diện hiển thị lỗi. Không có fallback sang dữ liệu giả và không báo thành công giả.

> Bản demo chạy **local**. Xác thực demo dùng token phiên lưu trong bộ nhớ máy chủ (khởi động lại backend thì phải đăng nhập lại). Đây không phải cơ chế bảo mật cho production.

## Chạy nhanh (local)

Yêu cầu:

- Node.js ≥ 20 (đã kiểm tra trên Node 24) và npm.
- Backend `bc15102_be` đang chạy. Xem [docs/LOCAL_DEMO_GUIDE.md](docs/LOCAL_DEMO_GUIDE.md).

```bash
npm install
cp .env.example .env      # VITE_API_MODE=http, VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
npm run dev               # http://localhost:5173
```

Origin của frontend phải nằm trong `CORS_ALLOWED_ORIGINS` của backend. Mặc định backend cho phép `http://localhost:5173` và `http://127.0.0.1:5173`, vì vậy hãy giữ cổng **5173**.

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Môi trường phát triển |
| `npm run build` | `tsc -b` + build production vào `dist/` (xem lưu ý về `.env.production` bên dưới) |
| `npm run preview` | Chạy thử bản build |
| `npm run lint` | oxlint |
| `npm test` | Unit test (Vitest): HTTP client, quy tắc khung nhận diện, phân quyền, múi giờ |
| `node e2e/be09-browser.mjs` | Kiểm thử trình duyệt thật trên stack kiểm thử cô lập. Xem [docs/FRONTEND_INTEGRATION_REPORT.md](docs/FRONTEND_INTEGRATION_REPORT.md) |
| `node e2e/be09-api-contract.mjs` | Kiểm thử hợp đồng API (đúng đường dẫn/payload của adapter) trên stack kiểm thử cô lập |

### Tài khoản demo

| Email | Vai trò |
|---|---|
| `admin@agriguard.demo` | Quản trị viên |
| `farmer@agriguard.demo` | Chủ vườn |
| `technician@agriguard.demo` | Cán bộ kỹ thuật |

**Mật khẩu do Project Owner cung cấp riêng.** Mật khẩu được cấu hình trong `.env` của backend (`DEMO_*_PASSWORD`). Mật khẩu không có trong mã nguồn frontend, không có trong biến `VITE_*` và không có trong tài liệu.

Quyền của từng vai trò do backend cấp (`GET /auth/me`). Giao diện chỉ ẩn hoặc hiện thao tác theo quyền đó, còn backend vẫn kiểm tra quyền trên từng API.

### Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VITE_API_MODE` | `http` | `http`: backend thật (mặc định). `mock`: chỉ để làm giao diện offline, phải đặt tường minh |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | Địa chỉ backend |
| `VITE_API_TIMEOUT_MS` | `30000` | Timeout request thường |
| `VITE_INFERENCE_TIMEOUT_MS` | `120000` | Timeout riêng cho nhận diện AI (DET-02) |
| `VITE_MOCK_LATENCY_MS`, `VITE_DEMO_ANCHOR_DATE` | — | Chỉ dùng ở chế độ mock |

**Không đặt mật khẩu, token hay secret vào biến `VITE_*`**, vì mọi biến `VITE_*` đều bị đóng gói vào bundle công khai.

> `.env.production` vẫn là `VITE_API_MODE=mock` (bản deploy tĩnh trước BE-09). BE-09 chỉ chạy local và không deploy. Việc chuyển cấu hình production thuộc BE-10. Để build bản chạy với backend: `VITE_API_MODE=http VITE_API_BASE_URL=... npx vite build`.

## Công nghệ

- React 19, TypeScript (strict), Vite 8, Tailwind CSS v4
- Thành phần kiểu shadcn/ui trên Radix
- React Router, TanStack Query, Zustand, React Hook Form + Zod
- Recharts, Leaflet, Lucide, Sonner
- Kiểm thử: Vitest (unit); Playwright chạy ngoài dự án (E2E, không thêm vào dependencies)

## Kiến trúc

```
src/
  app/            Khởi tạo ứng dụng, QueryClient (chỉ retry lỗi tạm thời cho query; mutation không retry)
  routes/         Router, route guard (checking / authenticated / unauthenticated / offline)
  components/     ui/ cơ sở · common/ nghiệp vụ (SignedImage, DetectionCanvas, bản đồ…) · charts/ · layouts/
  features/       auth, dashboard, farms, stations, detection, monitoring, alerts, journals, reports, settings
  services/
    contracts/    Interface dịch vụ (84 method) — UI chỉ phụ thuộc vào đây
    api/          HTTP adapter → FastAPI (mặc định)
    mock/         Mock adapter (chỉ khi VITE_API_MODE=mock; bị tree-shake khỏi bundle http)
    index.ts      Chọn adapter theo literal import.meta.env.VITE_API_MODE
  hooks/ stores/ types/ utils/
```

Quy ước tích hợp chính (chi tiết: [docs/FRONTEND_INTEGRATION_REPORT.md](docs/FRONTEND_INTEGRATION_REPORT.md)):

- **Response:**
  - Backend trả JSON trực tiếp, không bọc trong `data`.
  - Trường dùng camelCase, enum viết HOA, ID là chuỗi số.
  - Lỗi có `detail` tiếng Việt và header `X-Request-ID`. Frontend hiển thị `detail` và mã yêu cầu.
- **Xác thực:**
  - Bearer token lấy từ `/auth/login`, không có refresh token.
  - 401 khi đang có phiên thì xóa phiên, xóa cache truy vấn và quay về `/login`.
  - Lỗi mạng khi khởi động thì hiển thị màn hình "mất kết nối" (không đăng xuất).
- **Ảnh:**
  - URL ảnh là URL ký ngắn hạn (TTL 900 s) và không được lưu lại.
  - `SignedImage` tự làm mới truy vấn khi ảnh lỗi hoặc hết hạn.
  - Hướng ảnh (EXIF) đã được backend xử lý.
  - Bounding box dùng toạ độ chuẩn hoá 0..1.
- **Nhận diện AI:**
  - Ảnh gốc được gửi dạng multipart (không nén) hoặc theo `sampleId`.
  - Không có thanh tiến trình giả; giao diện chỉ hiển thị thời gian chờ thực.
  - Khung của mô hình gửi lại kèm `id` và `source: 'MODEL'`.
  - Khung vẽ tay không có `id` và có `confidence: null`.
- **Đính kèm:** gửi dạng multipart riêng (alert: ALT-07, nhật ký: JRN-06/07) sau khi lưu bản ghi. Nếu một số ảnh lỗi thì chỉ tải lại các ảnh đó, không tạo trùng nhật ký.
- **Báo cáo:** xem trước và lưu ở máy chủ. CSV tải về qua request có xác thực (UTF-8 BOM).
- **Không có dữ liệu ≠ 0:** dùng `hasCurrentData` và `stationsWithData`. Biểu đồ không vẽ điểm null thành 0. Telemetry null hiển thị "Chưa có dữ liệu".
- **Thời gian:** hiển thị theo `Asia/Ho_Chi_Minh`. Ngày dạng `YYYY-MM-DD` không bị đổi múi giờ.

## Quy tắc nghiệp vụ (do backend thực thi)

- Chỉ kết quả **đã xác minh** (VERIFIED/ADJUSTED) mới là quan sát giám sát. Nháp PENDING và ảnh bị loại không được tính.
- Đếm theo **phiên bẫy**:
  - _rầy trên bẫy_ = số đã xác minh của ảnh mới nhất;
  - _rầy mới_ = chênh lệch trong phiên (null khi số giảm).
  - Thay tấm bẫy (TRAP-01) đóng phiên cũ và mở phiên mới.
- **Một cảnh báo đang mở cho mỗi trạm:**
  - khi số rầy tăng, cảnh báo đang mở được nâng mức tại chỗ;
  - cảnh báo không tự đóng;
  - `pestCount` của cảnh báo là số tại thời điểm phát sinh.
- Ngưỡng mặc định của bản demo (DEMO_DEFAULT) chưa được chuyên gia xác nhận. Chỉ Quản trị viên được sửa.
- Hệ thống **không chỉ định thuốc, liều lượng hay lịch phun**, không gửi email/SMS/Zalo và chưa đồng bộ xuống thiết bị ESP32.

## Tài liệu

- [docs/LOCAL_DEMO_GUIDE.md](docs/LOCAL_DEMO_GUIDE.md) — chạy demo local (backend + frontend)
- [docs/FRONTEND_INTEGRATION_REPORT.md](docs/FRONTEND_INTEGRATION_REPORT.md) — báo cáo tích hợp BE-09, ma trận method, kiểm thử
- [AGENTS.md](AGENTS.md) — quy tắc cho người/tác tử sửa mã nguồn
- `artifacts/be09/` — ma trận tích hợp, báo cáo kiểm thử trình duyệt, bằng chứng mạng/lưu trữ, ảnh chụp, checklist demo
- [docs/ROUTES.md](docs/ROUTES.md) — màn hình và route
- [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md), [docs/MOCK_DATA.md](docs/MOCK_DATA.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — tài liệu giai đoạn mock (trước BE-09), giữ để tham chiếu. Hợp đồng chuẩn là `bc15102_be/docs/api/API_SPECIFICATION.md`.
