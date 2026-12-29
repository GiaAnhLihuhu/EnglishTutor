# Nhật ký xây app

Ghi lại đã làm gì với ứng dụng và vì sao, mới nhất nằm trên. Trở về [[Learning map]]. Ghi chú này nằm trong kho công khai, nên không ghi chuyện riêng của người học ở đây.

## 29/12/2026: Thanh trên màu trắng, luôn tải bản mới

- Trên laptop, thanh trên trong bài học, ôn tập, kiểm tra và thẻ từ chuyển sang nền trắng để tách khỏi menu tím.
- Thêm `sw.js`. Trước đây trình duyệt giữ tệp cũ tới 10 phút sau mỗi lần đưa bản mới lên. Giờ tải lại trang là thấy bản mới.

## 29/12/2026: Đợt 2, chức năng admin

**Đã làm**
- Người học: từ chối tài khoản, khóa và mở khóa, đổi tên và số từ mỗi ngày, mở sẵn bài, nhắn và nhắc học, đặt mật khẩu tạm, tải bảng CSV.
- Giao bài: viết, nói, học một bài hoặc một chủ đề, có hạn. Người học thấy trong mục Hôm nay.
- Chấm bài: lọc theo người và loại bài, xem bài đã chấm, chấm lại.
- Nội dung: duyệt hoặc đóng chủ đề, sửa, ẩn và thêm từ, thêm chủ đề, sửa thẳng từ bị báo lỗi.
- Cài đặt: cho tự tạo tài khoản, bước duyệt, Gemini chấm trước, báo kết quả, thêm admin, tải bản sao lưu, tải tiến độ thành tệp cho Obsidian.
- Menu bỏ mục Hồ sơ. Ảnh đại diện và tên nằm ở đầu menu, bấm vào là mở hồ sơ.

**Cần làm để bật**
- Chạy `cap-nhat-4.sql` trong Supabase. Chưa chạy thì web vẫn dùng được, chỉ các phần mới báo là chưa bật.

**Quyết định**
- Quên mật khẩu thì admin đặt mật khẩu tạm. Thư của Supabase bản mặc định chỉ gửi tới thành viên dự án.
- Từ sửa trên web nằm trong Supabase và được ưu tiên hơn ghi chú, nên ghi chú trong Obsidian không tự đổi theo.
- Tệp tiến độ có thông tin riêng, cất trong `rieng-tu`.

## 29/12/2026: Chỉnh bố cục và ô mật khẩu

**Đã làm**
- Ô mật khẩu nào cũng có nút con mắt để xem mình đang gõ gì. Bấm gửi thì ô tự ẩn lại.
- Trên laptop, menu nằm sát lề trái và nội dung dàn hết chiều ngang. Màn hình càng rộng thì càng nhiều cột.
- Menu luôn hiện, kể cả khi đang học, ôn thẻ, làm kiểm tra hay cuộn trang. Trang admin cũng vậy.
- Bấm menu giữa chừng thì bài học và bài viết vẫn được giữ. Bản ghi âm chưa nộp thì app hỏi lại trước khi rời trang.

**Quyết định**
- Câu hỏi, thẻ từ và bài giảng vẫn nằm trong khung vừa mắt ở giữa, để dòng chữ không quá dài.

## 29/12/2026: Giao diện mới, đợt 1

**Đã làm**
- Đổi cả app sang kiểu tím, vàng, trắng: nút vàng có viền dưới, khung trắng bo tròn, thẻ kiểu bìa hồ sơ, thanh tiến độ.
- Đăng nhập và Tạo tài khoản nằm chung trong một khung. Tài khoản tự tạo phải chờ admin duyệt.
- Trang học có việc hôm nay, chuỗi ngày và bảy ngày trong tuần. Hồ sơ có 12 huy hiệu.
- Trang admin chia thẻ Tổng quan, Người học, Chấm bài, Nội dung. Tổng quan nhắc tài khoản chờ duyệt, bài chưa chấm và ai nghỉ từ 3 ngày.

**Cần làm để bật**
- Trong Supabase, bật "Allow new users to sign up" và tắt "Confirm email".

**Quyết định**
- Icon dùng bộ Phosphor, một kiểu cho cả app. Bản miễn phí của Flaticon chỉ có ảnh PNG và phải ghi nguồn trên web.
- Bỏ hình đại diện emoji, thay bằng chữ cái đầu của tên trên màu nền tự chọn.
- Chuỗi ngày và huy hiệu tính lại từ nhật ký học, nên không cần thêm bảng trong Supabase.

**Đợt sau**
- Giao bài có hạn, tạm khóa tài khoản, chấm lại bài, sửa và duyệt từ trên web, cài đặt, xuất dữ liệu.

## 29/12/2026: Đợt 1, thẻ từ và khu ôn tập

**Đã làm**
- Mục Từ vựng mới, 4 chủ đề A1 đầu tiên, 172 từ: [[Me and my family]], [[Numbers, days and time]], [[Colours and shapes]], [[Clothes]].
- Thẻ từ có lịch ôn riêng cho từng từ, tính theo ngày. Hỏi khó dần: nhìn nghĩa, nghe, tự gõ, điền vào câu.
- Mỗi ngày mặc định 10 từ mới, đổi được trong Hồ sơ. Từ trong bài đã học tự vào bộ thẻ.
- Sai từ nào trong bài học thì thẻ của từ đó quay lại sớm. Từ đang yếu được ưu tiên ở phần nhớ lại bài cũ.
- Khu Ôn tập gom thẻ hôm nay, bài cũ, từ hay quên và sổ lỗi.
- Nút Báo lỗi ở thẻ và câu hỏi. Admin xem trong mục Chấm bài.

**Cần làm để bật**
- Chạy `supabase/cap-nhat-3.sql` trong Supabase.
- Soát từng chủ đề rồi đánh dấu ô `duyet`. Chủ đề chưa duyệt chỉ hiện ở chế độ dùng thử.

**Quyết định**
- Lịch ôn dùng thuật toán FSRS qua thư viện mã nguồn mở `ts-fsrs`.
- Cấp độ từ được so với danh sách CEFR-J. Vài từ thuộc A2 vẫn giữ vì cần cho chủ đề, như *married*, *cheap*, *triangle*.

## 29/12/2026: Cài skill thiết kế

- Impeccable 4.13.22: `impeccable`, kèm 5 agent phụ. Đã tắt gửi dữ liệu sử dụng và không bật phần tự chạy sau mỗi lần sửa tệp.
- Emil Kowalski: `mobile-native`, `gestures`, `emil-design-eng`.
- Tất cả nằm trong `.claude` và `.impeccable`, đã được bỏ qua khi đưa lên GitHub.

## 29/12/2026: Đề xuất mở rộng

- Viết đề xuất chương trình đầy đủ cho từ vựng, ngữ pháp, nghe, đọc, viết, nói, chia 6 đợt. Chọn bắt đầu từ thẻ từ và khu ôn tập.

## 27/12/2026: Bản đầu của web

- Chặng 0 với 7 bài học và 2 bài kiểm tra, đăng nhập, lưu tiến độ, trang admin.
- Gemini chấm bài nói, bài viết và xét các câu gõ khác mẫu. Admin chấm thì theo admin.
- Giao diện gọn hơn, hồ sơ cá nhân, làm tiếp bài dở, xem lại và làm lại câu sai.
- Điểm thấp vẫn được học tiếp. Phần sai quay lại khi ôn.
- Ghi âm bằng nút bấm hoặc giữ phím cách, nghe lại rồi mới nộp.
- Đổi mật khẩu được thu gọn, bấm mới mở.

## Mẫu cho lần sau

Ngày, đã làm gì, vì sao, còn việc gì.
