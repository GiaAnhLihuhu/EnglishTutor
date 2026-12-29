# Kịch bản tiếng Anh

Web học tiếng Anh từ A1 đến A2, chạy trên GitHub Pages và dùng Supabase để đăng nhập, lưu tiến độ. Bài tự viết và tự nói được Gemini chấm, admin có thể chấm lại. Câu gõ trong bài được so với đáp án mẫu trước, câu nào không khớp thì Gemini xét lại.

## Cài đặt Supabase

Làm một lần, theo đúng thứ tự.

1. **Tạo bảng.** Mở SQL Editor, tạo truy vấn mới, dán toàn bộ `supabase/cai-dat.sql` rồi bấm Run.
2. **Mở tạo tài khoản trên web.** Mở Authentication, vào Sign In / Providers, bật "Allow new users to sign up". Trong phần Email, tắt "Confirm email", vì email mặc định của Supabase chỉ gửi được cho thành viên của dự án. Tài khoản mới vẫn phải chờ admin duyệt mới vào học được.
3. **Tạo tài khoản admin.** Mở Authentication, vào Users, chọn Add user rồi Create new user, chọn Auto Confirm User.
4. **Đặt quyền admin.** Mở SQL Editor, dán `supabase/dat-admin.sql`, thay bằng email admin rồi bấm Run.
5. **Lưu khóa Gemini.** Mở Edge Functions, vào Secrets, thêm Key là `GEMINI_API_KEY` và Value là khóa Gemini. Không đặt khóa này vào mã nguồn.
6. **Tạo hàm chấm bài.** Mở Edge Functions, chọn Deploy a new function, Via Editor. Đặt tên `cham-bai`, thay toàn bộ mã mẫu bằng `supabase/functions/cham-bai/index.ts` rồi bấm Deploy.
7. **Duyệt người học.** Người học bấm Tạo tài khoản trên web. Admin đăng nhập, vào Tổng quan, nhập tên rồi bấm Duyệt.

Đã cài từ trước thì chạy thêm hai tệp, theo thứ tự: `supabase/cap-nhat-3.sql` để bật thẻ từ và nút Báo lỗi, `supabase/cap-nhat-4.sql` để bật giao bài, lời nhắn, khóa tài khoản, sửa từ trên web và cài đặt.

## Đưa lên GitHub Pages

Đẩy mã lên nhánh `main`. Trong Settings, Pages, chọn Deploy from a branch, nhánh `main`, thư mục `/ (root)`.

Thêm `?thu` vào cuối địa chỉ web để dùng thử mà không cần tài khoản.

## Obsidian

Mở thư mục `noi-dung` như một vault rồi bắt đầu từ ghi chú `Learning map`. Web đọc bài từ chính các ghi chú trong `noi-dung/bai-hoc`. Khi thêm bài mới, khai báo thêm trong `noi-dung/danh-sach.json`.

Từ vựng theo chủ đề nằm trong `noi-dung/tu-vung`. Người học chỉ thấy chủ đề có `duyet: true` ở đầu ghi chú. Chế độ dùng thử hiện tất cả.

Ghi chú riêng về người học đặt trong thư mục `rieng-tu`. Thư mục này không được đưa lên GitHub.

## Giấy phép

Icon Phosphor dùng giấy phép MIT, chữ Baloo 2 dùng SIL Open Font License. Bản giấy phép nằm trong `vendor` và `fonts`.
