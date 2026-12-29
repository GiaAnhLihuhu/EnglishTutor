# Kịch bản tiếng Anh

Web học tiếng Anh từ A1 đến A2, chạy trên GitHub Pages và dùng Supabase để đăng nhập, lưu tiến độ. Bài tự viết và tự nói được Gemini chấm, admin có thể chấm lại. Câu gõ trong bài được so với đáp án mẫu trước, câu nào không khớp thì Gemini xét lại.

## Cài đặt Supabase

Làm một lần, theo đúng thứ tự.

1. **Tạo bảng.** Mở SQL Editor, tạo truy vấn mới, dán toàn bộ `supabase/cai-dat.sql` rồi bấm Run.
2. **Tắt tự đăng ký.** Mở Authentication, vào Sign In / Providers, tắt "Allow new users to sign up".
3. **Tạo tài khoản.** Mở Authentication, vào Users, chọn Add user rồi Create new user. Tạo một tài khoản admin và một tài khoản cho mỗi người học. Chọn Auto Confirm User.
4. **Đặt quyền admin.** Mở SQL Editor, dán `supabase/dat-admin.sql`, thay bằng email admin rồi bấm Run.
5. **Lưu khóa Gemini.** Mở Edge Functions, vào Secrets, thêm Key là `GEMINI_API_KEY` và Value là khóa Gemini. Không đặt khóa này vào mã nguồn.
6. **Tạo hàm chấm bài.** Mở Edge Functions, chọn Deploy a new function, Via Editor. Đặt tên `cham-bai`, thay toàn bộ mã mẫu bằng `supabase/functions/cham-bai/index.ts` rồi bấm Deploy.
7. **Cho phép học.** Đăng nhập web bằng tài khoản admin, nhập tên cho từng người học rồi bấm Cho phép học.

Đã cài từ trước thì chạy thêm `supabase/cap-nhat-3.sql` để bật thẻ từ và nút Báo lỗi.

## Đưa lên GitHub Pages

Đẩy mã lên nhánh `main`. Trong Settings, Pages, chọn Deploy from a branch, nhánh `main`, thư mục `/ (root)`.

Thêm `?thu` vào cuối địa chỉ web để dùng thử mà không cần tài khoản.

## Obsidian

Mở thư mục `noi-dung` như một vault rồi bắt đầu từ ghi chú `Learning map`. Web đọc bài từ chính các ghi chú trong `noi-dung/bai-hoc`. Khi thêm bài mới, khai báo thêm trong `noi-dung/danh-sach.json`.

Từ vựng theo chủ đề nằm trong `noi-dung/tu-vung`. Người học chỉ thấy chủ đề có `duyet: true` ở đầu ghi chú. Chế độ dùng thử hiện tất cả.

Ghi chú riêng về người học đặt trong thư mục `rieng-tu`. Thư mục này không được đưa lên GitHub.
