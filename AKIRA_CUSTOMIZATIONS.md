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

## Gửi thay mặt và thao tác trong All Mail

- Super Admin vào **Vai trò → Thêm hoặc sửa → Gửi thay mặt (Send As)**. Cấp quyền gửi thư thông thường và chọn tài khoản cụ thể, tên miền hoặc tất cả thành viên. Nên thử trước với một hộp thư phòng ban. Quyền có hiệu lực cho mọi người trong Role, kể cả người dùng mới nếu đặt cho Role mặc định. Kiểm soát cả quyền gán Role, tạo người dùng và mã mời.
- Chỉ Super Admin được lưu cấu hình ủy quyền. Mặc định các Role đều tắt. Không ủy quyền các hộp thư thuộc Super Admin. Giới hạn tên miền và số lượt gửi của người thao tác vẫn áp dụng. Người dùng tải lại ứng dụng sau khi đổi quyền. Backend đọc lại quyền khi gửi.
- Ba khóa bổ sung là `email:send-as`, `all-email:reply`, `all-email:forward`. Hai thao tác sau cần cả quyền xem All Mail và gửi thư. Send As riêng lẻ không cho phép đọc hộp thư đại diện. Người có quyền đọc vẫn có thể sao chép nội dung vào thư mới.
- Trong All Mail, mở chi tiết thư để trả lời hoặc chuyển tiếp. Ưu tiên tài khoản nhận thư nếu được cấp quyền. Nếu không, giao diện cảnh báo và dùng hộp thư hiện hành. Kiểm tra trường người gửi trước khi xác nhận. Khi đổi địa chỉ, chỉ thay phần chữ ký tự động. Không thay chữ ký nằm trong nội dung trích dẫn.
- Bản Đã gửi và tham chiếu tệp thuộc hộp thư được chọn. Hạn mức tính cho người thao tác. Group Email kiểm tra địa chỉ đại diện theo quy tắc hiện hành, nên người được ủy quyền có thể gửi vào các nhóm mà địa chỉ đó được phép gửi. Worker ghi sự kiện sendAs.saved gồm ID người thao tác, hộp thư và thư đã lưu. Đây không phải nhật ký giao nhận bền vững.
- Kiểm tra `mail-worker/src/akira/send-as/`, `mail-vue/src/akira/send-as/`, role-service, user-service, email-service, GET /email/senders, TinyMCE, views/role, views/content và layout/write khi cập nhật upstream. Nếu upstream nhận PR #631, giữ kiểm tra phạm vi phía máy chủ và tránh bật đồng thời hai bộ chọn người gửi.
- Migration `akira_003DB()` tạo `akira_send_as_permission` theo role_id, lưu phạm vi và hai cờ trong policy JSON. Không thay đổi bảng role. Khi rollback code có thể giữ nguyên bảng mới. Tắt các quyền trước khi rollback nếu không muốn khôi phục quyền cũ lúc triển khai lại.
