# Lịch sử đồng bộ Cloud Mail Akira

Nhật ký các đợt đồng bộ và thay đổi có ảnh hưởng đến bảo trì. Giờ/ngày theo Việt Nam (UTC+7). Đây là nhật ký chọn lọc, bắt đầu từ các lần đồng bộ đã xác minh gần nhất; lịch sử đầy đủ nằm trong Git.

| Ngày | Upstream | Akira / thay đổi | Kết quả kiểm tra và triển khai |
| --- | --- | --- | --- |
| 29/12/2026 | [`ae77c4d`](https://github.com/maillab/cloud-mail/commit/ae77c4d), 7 commit | [PR #6](https://github.com/akira6789/cloud-mail/pull/6), [`ea239a9`](https://github.com/akira6789/cloud-mail/commit/ea239a9). Tích hợp #739, #740, #741; sửa Reply thư đã gửi, khởi tạo, tách migration Akira. | [Deploy #105](https://github.com/akira6789/cloud-mail/actions/runs/52469186701) thành công. Rà soát sau merge: 24/24 test Akira đạt. |
| 29/12/2026 | `ae77c4d` (không đổi) | [PR #7](https://github.com/akira6789/cloud-mail/pull/7), [`cbb8123`](https://github.com/akira6789/cloud-mail/commit/cbb8123). Xóa 30 dòng trong 2 tệp; bỏ helper unread dư thừa và truy vấn kiểm tra phiên bản; giữ API Worker tương thích và nút unread. | 24/24 test đạt, [Deploy #106](https://github.com/akira6789/cloud-mail/actions/runs/52482221535) thành công. |
| 30/12/2026 | [`7b1db17`](https://github.com/maillab/cloud-mail/commit/7b1db17), 2 commit ([PR #742](https://github.com/maillab/cloud-mail/pull/742)) | [`a14174b`](https://github.com/akira6789/cloud-mail/commit/a14174b). Merge không xung đột; thay phần phân tích thư bằng `PostalMime.parse(message.raw)`, giữ Group Email. | 24/24 test đạt, [Deploy #107](https://github.com/akira6789/cloud-mail/actions/runs/52689675515) thành công. Chưa thử nhận email thực tế. |
| 30/12/2026 | `7b1db17` (không đổi) | Thêm tùy chỉnh logo trong Cấu hình hệ thống, lưu KV độc lập, giữ migration hiện tại. | 28/28 test Akira và kiểm tra cú pháp đạt trên bản cục bộ. Chưa build cục bộ do thiếu dependency; đang chờ merge/deploy. |

## Ghi lần đồng bộ tiếp theo

Thêm một dòng với ngày, SHA upstream, số commit mới, PR/commit Akira, tệp hoặc tính năng ảnh hưởng, cách giải quyết xung đột (nếu có), kiểm thử đã chạy và link workflow deploy. Khi chưa có kết quả, ghi "đang chờ" hoặc "chưa kiểm tra". Không cần ghi lại nội dung commit đã có trong Git. Thay đổi chỉ liên quan tài liệu không cần ghi từng commit vào bảng.
