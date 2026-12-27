-- Chạy sau khi đã tạo tài khoản admin trong Authentication > Users.
-- Thay email bên dưới bằng email admin của bạn.
update public.profiles set role = 'admin', name = 'Admin'
where email = lower('EMAIL-ADMIN-CUA-BAN');
