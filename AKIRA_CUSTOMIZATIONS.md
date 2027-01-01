# Bảo trì bản Cloud Mail của Akira

Đối chiếu ngày 01/01/2027: điểm khôi phục Akira `1e31961` (tag `akira-stable-before-typescript`), upstream `8a052fe`. Nhánh đồng bộ giữ lịch sử hai kho và chuyển các điểm tích hợp riêng sang TypeScript. Khi cập nhật, đọc [AGENTS.md](AGENTS.md) và ghi kết quả thực tế trong [SYNC_HISTORY.md](SYNC_HISTORY.md).

## Những phần cần giữ khi cập nhật từ maillab/cloud-mail

| Tính năng | Vị trí chính |
| --- | --- |
| Cấu hình nhóm | `mail-vue/src/views/group-setting/index.vue`, `mail-worker/src/entity/setting.ts`, cột `setting.group_config` |
| Phân phối thư nhóm | `mail-worker/src/akira/group/`, điểm gọi trong `src/email/email.ts` và `src/service/email-service.ts` của Worker |
| Chữ ký theo địa chỉ | `account.signature`, `mail-worker/src/service/account-service.ts`, `mail-vue/src/layout/write/index.vue` |
| Nút đánh dấu chưa đọc | `mail-vue/src/components/email-scroll/index.vue`, `mail-vue/src/views/content/index.vue`, icon; dùng cơ chế upstream qua `useMailActions.ts`, `emailRead()` |
| Đổi tên người dùng | `mail-vue/src/views/user/index.vue`, `mail-vue/src/request/user.ts`, Worker `api/user-api.ts`, `service/user-service.ts`, `security/security.ts` |
| Ưu tiên lưu trữ | `mail-worker/src/service/r2-service.ts`, cấu hình binding R2 |
| Logo website | `mail-vue/src/akira/branding/LogoSetting.vue`, Worker `src/akira/branding/logo.ts`, `/setting/setLogo`, KV `akira:branding:logo:v1` |
| Tiếng Việt | `mail-vue/src/i18n/vi.ts`, `mail-worker/src/i18n/vi.ts` |
| Ảnh trong thư | Kiểm tra lại `mail-worker/src/service/proxy-service.ts` và cách viết lại URL khi trả lời |
| Nâng cấp dữ liệu | `mail-worker/src/init/akira-init.ts`, `init.ts` và `service/setting-service.ts` trong Worker |

## Các điểm đã chuyển sang upstream và tùy chỉnh còn giữ

- **Unread:** sử dụng `PUT /email/read` với `EmailUnreadEnum.UNREAD` (0), cập nhật cache qua `setReadState()` trong `mail-vue/src/composables/useMailActions.ts`. Giữ hai nút riêng tại danh sách và chi tiết thư. Hàm frontend `emailUnread()` đã xóa ở PR #7; Worker vẫn giữ `PUT /email/unread` làm API tương thích. Chỉ bỏ API cũ khi đã xác minh các client ngoài giao diện không còn phụ thuộc.
- **WebSocket:** năm tệp trong thư mục `mail-worker/src/websocket/` và `mail-vue/src/websocket/` đã khớp upstream `7b1db17`. Cập nhật theo upstream, giữ các điểm phát thông báo trong luồng Group Email sau khi lưu thành công.
- **Nhận thư:** PR upstream #742 đổi thành `PostalMime.parse(message.raw)` trong `mail-worker/src/email/email.ts` để giữ byte gốc và bảng mã MIME. Giữ cách phân tích này khi merge, đồng thời giữ kiểm tra và phân phối nhóm của Akira trong cùng tệp.
- **Giới thiệu/phiên bản:** Akira bỏ thẻ giới thiệu trong trang cấu hình hệ thống và PR #7 đã xóa truy vấn GitHub Release, biến trạng thái cập nhật và hàm `jump()` dư thừa. Không khôi phục nhầm trong lúc đồng bộ.
- **Đổi tên:** `PUT /user/setName` hiện dùng chung quyền `user:set-pwd` với đổi mật khẩu. Chưa có quyền đổi tên riêng; nếu tách quyền cần kiểm tra mặc định và tương thích Role hiện có.
- **Lưu trữ:** Akira chọn R2 khi có binding `env.r2`, sau đó S3 khi có đầy đủ cấu hình, cuối cùng KV. Upstream ưu tiên S3 trước R2. Không tự đảo thứ tự vì có thể thay đổi nơi đọc/ghi tệp đính kèm. Xác minh binding thực tế trước mọi thay đổi.
- **Migration:** `AKIRA_DB_VERSION = 3` tại `mail-worker/src/init/akira-init.ts`. Các migration riêng tạo `setting.group_config`, `account.signature` và bảng `akira_send_as_permission`. Giữ kiểm tra schema v3.7 từ upstream và tránh trùng cột/bảng khi thêm chức năng mới.

## Logo website

- Trang `/system-settings` → Cá nhân hóa → Logo website hỗ trợ PNG, JPEG, WebP tối đa 256 KiB, xem trước ảnh và khôi phục mặc định. Dùng quyền hiện có `setting:set`; quyền chỉ xem cấu hình không được ghi.
- Logo là dữ liệu ảnh công khai, lưu riêng trong KV qua `akira:branding:logo:v1`, không dùng thêm bảng/cột D1, không phụ thuộc R2/S3. Worker kiểm tra kiểu, kích thước và chữ ký tệp; không nhận SVG hoặc URL bên ngoài. `/setting/query` và `/setting/websiteConfig` trả về `akiraLogo`; `PUT /setting/setLogo` ghi hoặc xóa đúng khóa này. Logo có thể cần thời gian lan truyền theo cơ chế KV.
- Hiển thị tại thanh bên, trang đăng nhập/đăng ký và favicon. Khi chưa cấu hình, giữ giao diện mặc định. Biểu tượng PWA đã cài và ảnh màn hình chờ trước khi tải cấu hình vẫn dùng tài nguyên build. Khi sync kiểm tra các điểm gọi trên và kiểm thử logo trong `mail-worker/test/akira-logo.test.mjs`.

## Group Email

- `group-service.ts` đọc ba dạng quy tắc cũ gồm `"*"`, mảng địa chỉ và đối tượng có `members`, `senders`. Chỉ mở rộng tài khoản chưa xóa cùng domain với nhóm. Loại người gửi và địa chỉ nhóm khỏi danh sách mở rộng. Địa chỉ nhận trực tiếp vẫn được giữ. Quyền gửi theo domain nội bộ và danh sách cho phép. Bộ lọc địa chỉ From không xác thực danh tính người gửi SMTP.
- `group-store.ts` chỉ lấy ID và địa chỉ cần thiết. Truy vấn danh sách được chia tối đa 80 giá trị mỗi lần. Nhóm toàn domain vẫn cần đọc tất cả tài khoản phù hợp. Giới hạn tài nguyên Worker và số truy vấn D1 vẫn áp dụng.
- Với thư nội bộ, `sendInternal` mở rộng To, CC, BCC trước khi ghi thư đã gửi. `HandleOnSiteEmail` kiểm tra quyền từng người và dùng lại khóa tệp. Nếu có người nhận bên ngoài, đường gửi qua nhà cung cấp vẫn theo upstream.
- Với thư đến qua Email Routing, kiểm tra quyền trước khi tải tệp. `group-delivery.ts` chuẩn bị tệp một lần, gọi `att-service.ts` với `required` để dừng nếu tải thất bại sau các lần thử. Dùng chung khóa lưu trữ và ghi riêng từng thư cùng metadata tệp trong một giao dịch D1. Khi sửa cơ chế dọn tệp cần kiểm tra mọi tham chiếu còn lại trước khi xóa đối tượng.
- `deliver` tiếp tục sau lỗi lưu từng hộp thư. WebSocket chỉ chạy sau khi ghi thành công. Lỗi một phần được ghi theo số lượng. Thư nội bộ có lỗi lưu được đánh dấu BOUNCED trong mục Đã gửi. Thư đến được từ chối khi không có người đủ quyền. Nếu toàn bộ lượt lưu thất bại, Worker báo lỗi. Không tự gửi lại cả nhóm khi chỉ một phần thất bại.
- Chưa có hàng đợi, nhật ký giao nhận bền vững hay cơ chế chống trùng giữa các lần chạy. Nếu bổ sung Queues, cần khóa chống trùng theo thư và tài khoản, lưu trạng thái độc lập và tránh chạy cả hai đường phân phối. Không đưa nội dung tệp lớn vào thông điệp hàng đợi.

## Quy trình đồng bộ

1. Tạo nhánh từ main, merge upstream giữ lịch sử. Rà soát các điểm gọi trên, nhất là khi upstream đổi cách lưu thư, quyền, tệp hoặc thêm tính năng nhóm. Mỗi thư chỉ được phân phối qua một đường.
2. Giữ nguyên số phiên bản migration upstream. Dùng `akira_NNNDB` và `AKIRA_DB_VERSION` cho thay đổi riêng. Kiểm tra cả cache cấu hình, ánh xạ cột và binding D1, KV, R2, WebSocket.
3. Chạy từ gốc repo bằng Node 24: `node --test mail-worker/test/akira-*.test.mjs mail-vue/test/akira-reply.test.mjs`. Các bài thử nhóm dùng dịch vụ giả lập. Cài dependencies bằng `pnpm install --frozen-lockfile` trong từng dự án. Chạy `pnpm run typecheck` trong Worker. Chạy `pnpm run build` trong mail-vue rồi `pnpm exec wrangler deploy --dry-run --outdir /tmp/cloud-mail-check --config wrangler.toml` trong mail-worker.
4. Kiểm tra nhóm cố định và toàn domain, chặn người gửi, CC/BCC trùng, ảnh CID, tệp đính kèm, thông báo và xóa thư độc lập trên hộp thư thử nghiệm. Khi merge vào main, theo dõi GitHub Actions deploy đúng commit. Nếu cần rollback, revert thay đổi mã nguồn và kiểm tra deploy lại; không tự rollback schema hoặc xóa dữ liệu. Ghi kết quả kiểm tra, merge, deploy và các giới hạn chưa kiểm chứng trong `SYNC_HISTORY.md`.

## Gửi thay mặt và thao tác trong All Mail

- Super Admin vào **Vai trò → Thêm hoặc sửa → Gửi thay mặt (Send As)**. Cấp quyền gửi thư thông thường và chọn tài khoản cụ thể, tên miền hoặc tất cả thành viên. Nên thử trước với một hộp thư phòng ban. Quyền có hiệu lực cho mọi người trong Role, kể cả người dùng mới nếu đặt cho Role mặc định. Kiểm soát cả quyền gán Role, tạo người dùng và mã mời.
- Chỉ Super Admin được lưu cấu hình ủy quyền. Mặc định các Role đều tắt. Không ủy quyền các hộp thư thuộc Super Admin. Giới hạn tên miền và số lượt gửi của người thao tác vẫn áp dụng. Người dùng tải lại ứng dụng sau khi đổi quyền. Backend đọc lại quyền khi gửi.
- Ba khóa bổ sung là `email:send-as`, `all-email:reply`, `all-email:forward`. Hai thao tác sau cần cả quyền xem All Mail và gửi thư. Send As riêng lẻ không cho phép đọc hộp thư đại diện. Người có quyền đọc vẫn có thể sao chép nội dung vào thư mới.
- Trong All Mail, mở chi tiết thư để trả lời hoặc chuyển tiếp. Ưu tiên tài khoản nhận thư nếu được cấp quyền. Nếu không, giao diện cảnh báo và dùng hộp thư hiện hành. Kiểm tra trường người gửi trước khi xác nhận. Khi đổi địa chỉ, chỉ thay phần chữ ký tự động. Không thay chữ ký nằm trong nội dung trích dẫn.
- Bản Đã gửi và tham chiếu tệp thuộc hộp thư được chọn. Hạn mức tính cho người thao tác. Group Email kiểm tra địa chỉ đại diện theo quy tắc hiện hành, nên người được ủy quyền có thể gửi vào các nhóm mà địa chỉ đó được phép gửi. Worker ghi sự kiện sendAs.saved gồm ID người thao tác, hộp thư và thư đã lưu. Đây không phải nhật ký giao nhận bền vững.
- Kiểm tra `mail-worker/src/akira/send-as/`, `mail-vue/src/akira/send-as/`, role-service, user-service, email-service, GET /email/senders, TinyMCE, views/role, views/content và layout/write khi cập nhật upstream. Nếu upstream nhận PR #631, giữ kiểm tra phạm vi phía máy chủ và tránh bật đồng thời hai bộ chọn người gửi.
- Migration `akira_003DB()` tạo `akira_send_as_permission` theo role_id, lưu phạm vi và hai cờ trong policy JSON. Không thay đổi bảng role. Khi rollback code có thể giữ nguyên bảng mới. Tắt các quyền trước khi rollback nếu không muốn khôi phục quyền cũ lúc triển khai lại.

## Kiến trúc TypeScript (01/01/2027)

- Tái sử dụng DTO Zod của upstream; bổ sung trường Akira cho chữ ký, tên, logo, Send As và `fromAllMail`. Worker lấy ngữ cảnh theo từng event qua `hono/context.ts` (AsyncLocalStorage), không truyền context JS cũ vào service.
- Giữ migration `v3_7DB()` upstream và version độc lập `AKIRA_DB_VERSION = 3`. Không thêm hoặc xóa schema Akira trong đợt này.
- Giữ `PUT /email/unread` tương thích client cũ; UI vẫn dùng `PUT /email/read`. Danh sách người dùng của Group Email đọc từng trang 50 theo giới hạn upstream, tối đa 500 người như trước.
- Khi kiểm tra bản này, chú ý cả DTO không tự loại bỏ trường riêng và tính cô lập quyền trong Send As. Không coi kiểm thử giả lập là kiểm tra giao nhận production.
