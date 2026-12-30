# Hướng dẫn làm việc với Cloud Mail Akira

Repo: `akira6789/cloud-mail`. Upstream: `maillab/cloud-mail` (nhánh `main`).

## Trước khi thay đổi

- Đọc [AKIRA_CUSTOMIZATIONS.md](AKIRA_CUSTOMIZATIONS.md) để nắm các tùy chỉnh hiện hành và [SYNC_HISTORY.md](SYNC_HISTORY.md) để biết lần đồng bộ gần nhất.
- Xác minh nhánh, SHA và diff hiện tại. Tài liệu là hướng dẫn bảo trì; kiểm tra mã nguồn thực tế nếu thấy khác biệt. Tôn trọng phạm vi yêu cầu của người dùng.
- Ưu tiên tái sử dụng chức năng upstream đã có, tránh duy trì hai cơ chế song song. Giữ các phần riêng cần thiết trong module Akira; hạn chế sửa tệp gốc và định dạng lại hàng loạt.

## Bảo toàn tính năng và dữ liệu

- Giữ Group Email, chữ ký theo địa chỉ, Send As theo Role, Reply/Forward trong All Mail, tiếng Việt, nút đánh dấu chưa đọc, tên người dùng, proxy ảnh và ưu tiên R2 như mô tả trong tài liệu.
- Giữ kiểm tra quyền phía Worker, tránh mở rộng phạm vi Role ngầm. Kiểm tra luồng nhóm khi chỉnh sửa gửi/nhận, tệp dùng chung và WebSocket.
- Giữ số migration upstream (`v3_xDB()`). Migration Akira dùng `akira_NNNDB()`, cập nhật `AKIRA_DB_VERSION` khi cần. Kiểm tra tính lặp lại, trùng schema, dữ liệu cũ và binding D1/KV/R2. Không xóa dữ liệu hoặc tự đổi cấu hình production.
- Không ghi token, mật khẩu, JWT secret, nội dung email hay giá trị bí mật vào mã, tài liệu hoặc log.

## Đồng bộ và kiểm thử

- So sánh commit mới với main và rà soát tệp dùng chung. Ưu tiên merge giữ lịch sử trên nhánh riêng và PR; chỉ dùng Sync fork trực tiếp khi xác minh có thể hợp nhất an toàn trong phạm vi đã được yêu cầu. Không discard commit riêng, force-push hoặc ghi đè toàn bộ fork bằng upstream.
- Chạy các kiểm thử liên quan. Với thay đổi mã, chạy từ gốc repo bằng Node 24:
  ```sh
  node --test mail-worker/test/akira-*.test.mjs mail-vue/test/akira-reply.test.mjs
  ```
- Nếu môi trường cho phép, cài dependency bằng `pnpm install --frozen-lockfile` trong từng dự án, build Vue và chạy Wrangler dry-run Worker như mô tả trong tài liệu. Báo rõ kiểm tra nào chưa chạy; test giả lập và build không chứng minh email thực tế đã hoạt động.
- Khi được yêu cầu merge/deploy, xác minh đúng commit trên main và kết quả Cloudflare qua GitHub Actions. Chỉ sửa tài liệu ở gốc không cần kích hoạt deploy ứng dụng.

## Cập nhật tài liệu

- `AKIRA_CUSTOMIZATIONS.md`: cập nhật cùng thay đổi nếu chức năng riêng, phân quyền, migration, vị trí tệp, API hoặc cơ chế upstream thay đổi. Giữ thông tin vẫn còn đúng.
- `SYNC_HISTORY.md`: thêm một dòng cho mỗi đợt đồng bộ upstream; ghi thêm những thay đổi lớn của Akira hoặc loại bỏ chức năng trùng lặp. Ghi ngày, SHA upstream/Akira nếu có, PR, xử lý xung đột, kiểm thử và trạng thái deploy đã xác minh. Nếu deploy đang chờ, ghi rõ và cập nhật khi có kết quả; không cần tái deploy chỉ để sửa log.
- `AGENTS.md`: chỉ sửa khi quy trình hoặc nguyên tắc dài hạn thay đổi. Không thêm yêu cầu hay giới hạn ngoài phạm vi được người dùng chấp thuận.
- Không cần ghi nhật ký mọi commit nhỏ. Không tự suy diễn số bài test, trạng thái deploy hoặc kết quả production.
