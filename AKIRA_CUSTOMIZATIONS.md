# Bảo trì bản Cloud Mail của Akira

## Những phần cần giữ khi cập nhật từ maillab/cloud-mail

| Tính năng | Vị trí chính |
| --- | --- |
| Cấu hình nhóm | `mail-vue/src/views/group-setting/index.vue`, `mail-worker/src/entity/setting.js`, cột `setting.group_config` |
| Phân phối thư nhóm | `mail-worker/src/akira/group/`, điểm gọi trong `src/email/email.js` và `src/service/email-service.js` của Worker |
| Chữ ký theo địa chỉ | `account.signature`, `mail-worker/src/service/account-service.js`, `mail-vue/src/layout/write/index.vue` |
| Đánh dấu chưa đọc | `mail-vue/src/views/content/index.vue`, `mail-vue/src/store/email.js`, `mail-worker/src/api/email-api.js` |
| Thông báo thời gian thực | `mail-worker/src/websocket/`, `mail-vue/src/websocket/client.js` |
| Tiếng Việt | `mail-vue/src/i18n/vi.js`, `mail-worker/src/i18n/vi.js` |
| Ảnh trong thư | Kiểm tra lại `mail-worker/src/service/proxy-service.js` và cách viết lại URL khi trả lời |
| Nâng cấp dữ liệu | `mail-worker/src/init/akira-init.js`, `init.js` và `service/setting-service.js` trong Worker |

## Group Email

- `group-service.js` đọc ba dạng quy tắc cũ gồm `"*"`, mảng địa chỉ và đối tượng có `members`, `senders`. Chỉ mở rộng tài khoản chưa xóa cùng domain với nhóm. Loại người gửi và địa chỉ nhóm khỏi danh sách mở rộng. Địa chỉ nhận trực tiếp vẫn được giữ. Quyền gửi theo domain nội bộ và danh sách cho phép. Bộ lọc địa chỉ From không xác thực danh tính người gửi SMTP.
- `group-store.js` chỉ lấy ID và địa chỉ cần thiết. Truy vấn danh sách được chia tối đa 80 giá trị mỗi lần. Nhóm toàn domain vẫn cần đọc tất cả tài khoản phù hợp. Giới hạn tài nguyên Worker và số truy vấn D1 vẫn áp dụng.
- Với thư nội bộ, `sendInternal` mở rộng To, CC, BCC trước khi ghi thư đã gửi. `HandleOnSiteEmail` kiểm tra quyền từng người và dùng lại khóa tệp. Nếu có người nhận bên ngoài, đường gửi qua nhà cung cấp vẫn theo upstream.
- Với thư đến qua Email Routing, kiểm tra quyền trước khi tải tệp. `group-delivery.js` chuẩn bị tệp một lần, gọi `att-service.js` với `required` để dừng nếu tải thất bại sau các lần thử. Dùng chung khóa lưu trữ và ghi riêng từng thư cùng metadata tệp trong một giao dịch D1. Khi sửa cơ chế dọn tệp cần kiểm tra mọi tham chiếu còn lại trước khi xóa đối tượng.
- `deliver` tiếp tục sau lỗi lưu từng hộp thư. WebSocket chỉ chạy sau khi ghi thành công. Lỗi một phần được ghi theo số lượng. Thư nội bộ có lỗi lưu được đánh dấu BOUNCED trong mục Đã gửi. Thư đến được từ chối khi không có người đủ quyền. Nếu toàn bộ lượt lưu thất bại, Worker báo lỗi. Không tự gửi lại cả nhóm khi chỉ một phần thất bại.
- Chưa có hàng đợi, nhật ký giao nhận bền vững hay cơ chế chống trùng giữa các lần chạy. Nếu bổ sung Queues, cần khóa chống trùng theo thư và tài khoản, lưu trạng thái độc lập và tránh chạy cả hai đường phân phối. Không đưa nội dung tệp lớn vào thông điệp hàng đợi.

## Quy trình đồng bộ

1. Tạo nhánh từ main, merge upstream giữ lịch sử. Rà soát các điểm gọi trên, nhất là khi upstream đổi cách lưu thư, quyền, tệp hoặc thêm tính năng nhóm. Mỗi thư chỉ được phân phối qua một đường.
2. Giữ nguyên số phiên bản migration upstream. Dùng `akira_NNNDB` và `AKIRA_DB_VERSION` cho thay đổi riêng. Kiểm tra cả cache cấu hình, ánh xạ cột và binding D1, KV, R2, WebSocket.
3. Trong mail-worker dùng Node 24 chạy `node --test test/akira-*.test.mjs`. Các bài thử nhóm dùng dịch vụ giả lập. Cài dependencies bằng `pnpm install --frozen-lockfile` trong từng dự án. Chạy `pnpm run build` trong mail-vue rồi `pnpm exec wrangler deploy --dry-run --outdir /tmp/cloud-mail-check --config wrangler.toml` trong mail-worker.
4. Kiểm tra nhóm cố định và toàn domain, chặn người gửi, CC/BCC trùng, ảnh CID, tệp đính kèm, thông báo và xóa thư độc lập trên hộp thư thử nghiệm. Khi merge vào main, theo dõi GitHub Actions deploy đúng commit. Nếu cần rollback, revert PR và kiểm tra deploy lại.
