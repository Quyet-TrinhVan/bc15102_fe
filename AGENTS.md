# AGENTS.md — bc15102_fe (AgriGuard AI frontend)

Hướng dẫn cho tác tử (AI hoặc người) sửa mã nguồn frontend này.

## Nguyên tắc bắt buộc

- **Backend là nguồn sự thật** (`../bc15102_be`) cho hợp đồng API, xác thực, phân quyền và quy tắc nghiệp vụ. Frontend chỉ quyết định phần hiển thị.
- **Chế độ API (`VITE_API_MODE=http`, mặc định) không bao giờ fallback sang mock:**
  - Không giả thành công, không dữ liệu nghiệp vụ giả.
  - Không số đếm ngẫu nhiên, box giả hay % tiến độ giả.
  - Lỗi được hiển thị kèm mã yêu cầu (`requestId`).
- **Bí mật:**
  - Không hardcode mật khẩu hay token trong mã nguồn, trong biến `VITE_*`, trong tài liệu hay trong artifact.
  - Không log bearer token hay token ký, và không đặt token vào URL.
  - Mật khẩu demo do Project Owner cung cấp riêng.
- **Quyền:** dùng `usePermission(...)` / `<Can permission>`; quyền lấy từ `role.permissions` của `/auth/me`, không tự suy theo tên vai trò.
- Không dùng `any` hàng loạt, `@ts-ignore`, `@ts-nocheck` hay ép kiểu không an toàn. Không tắt rule lint để build pass. Không xóa hoặc skip test.
- Giữ npm và `package-lock.json`. Không nâng cấp phụ thuộc hàng loạt; mọi phụ thuộc mới phải ghi vào `docs/FRONTEND_INTEGRATION_REPORT.md`.
- Không commit hay push khi chưa được yêu cầu. Không triển khai công khai.

## Quy ước tích hợp

- Mọi lời gọi đi qua `src/services` (`@/services`). Adapter HTTP nằm ở `src/services/api/index.ts`; hợp đồng ở `src/services/contracts/*`.
- Kiểm tra chế độ mock bằng `isMockMode` từ `@/config/env`. Code chỉ dành cho mock phải được bọc trong điều kiện này.
- Upload dùng `FormData`; không tự đặt `Content-Type`.
- Xác nhận nhận diện (DET-03) dùng `toBoxInputs` trong `src/utils/detectionBoxes.ts`: box model **phải** có `id` + `source:"MODEL"`.
- Hiển thị `null` là "—" hoặc "Chưa có dữ liệu", khác với 0 (`hasCurrentData`, `stationsWithData`).
- Thời gian hiển thị theo Asia/Ho_Chi_Minh (`src/utils/date.ts`).

## Lệnh

```bash
npm run dev            # Vite, mặc định dùng backend http://127.0.0.1:8000/api/v1
npx tsc -b --noEmit    # kiểm tra kiểu
npm run lint           # oxlint
npm test               # Vitest (unit)
npm run build          # build (.env.production hiện dùng mock — xem README)
```

Kiểm thử trình duyệt và hợp đồng API: `e2e/be09-browser.mjs` và `e2e/be09-api-contract.mjs`.
- **Chỉ** chạy trên stack kiểm thử cô lập `agriguard-test` (`AGRIGUARD_E2E_ENV_FILE=../bc15102_be/.env.test`).
- Không bao giờ chạy kiểm thử phá hủy dữ liệu trên CSDL dev.

## Tài liệu

- `README.md`
- `docs/FRONTEND_INTEGRATION_REPORT.md`
- `docs/LOCAL_DEMO_GUIDE.md`
- `artifacts/be09/*` (ma trận tích hợp, báo cáo kiểm thử, bằng chứng)
