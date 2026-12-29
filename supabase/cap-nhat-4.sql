-- Bản cập nhật 4: khóa tài khoản, giao bài, lời nhắn, cài đặt và sửa từ ngay trên web.
-- Chạy một lần trong SQL Editor. Chạy lại cũng không mất dữ liệu.
alter table public.profiles add column if not exists daily_new int not null default 10;
alter table public.profiles add column if not exists open_lessons text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('pending','learner','admin','locked'));
alter table public.profiles drop constraint if exists profiles_daily_check;
alter table public.profiles add constraint profiles_daily_check check (daily_new between 0 and 50);
-- Quyền sửa hồ sơ người khác vẫn chỉ dành cho admin, theo quy tắc profiles_admin đã có.
grant update (daily_new, open_lessons) on public.profiles to authenticated;

-- Admin không tự bỏ quyền của mình, để luôn còn ít nhất một admin.
create or replace function public.keep_own_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role and old.id = auth.uid() then raise exception 'khong-tu-doi-quyen'; end if;
  return new;
end $$;
revoke execute on function public.keep_own_role() from public, anon, authenticated;
drop trigger if exists profiles_keep_own_role on public.profiles;
create trigger profiles_keep_own_role before update on public.profiles for each row execute function public.keep_own_role();

create table if not exists public.settings (
  id boolean primary key default true check (id),
  signup_open boolean not null default true,
  approve_first boolean not null default true,
  ai_first boolean not null default true,
  tell_results boolean not null default true
);
insert into public.settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('write','speak','lesson','topic')),
  ref text not null default '' check (length(ref) <= 80),
  prompt text not null default '' check (length(prompt) <= 1000),
  due date,
  created_at timestamptz not null default now()
);
create index if not exists assignments_learner on public.assignments (learner_id, created_at);

-- learner_id để trống là lời nhắn cho mọi người học.
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid references public.profiles(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

-- Phần admin sửa trên web, đè lên nội dung trong ghi chú.
create table if not exists public.content_edits (
  kind text not null check (kind in ('topic','word')),
  id text not null check (length(id) <= 160),
  data jsonb not null check (octet_length(data::text) < 4000),
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);

alter table public.settings enable row level security;
alter table public.assignments enable row level security;
alter table public.notices enable row level security;
alter table public.content_edits enable row level security;
revoke all on public.settings, public.assignments, public.notices, public.content_edits from anon, authenticated;
grant select on public.settings, public.assignments, public.notices, public.content_edits to authenticated;
grant update (signup_open, approve_first, ai_first, tell_results) on public.settings to authenticated;
grant insert, delete on public.assignments, public.notices to authenticated;
grant insert, update, delete on public.content_edits to authenticated;

drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to authenticated using ((select public.my_role()) in ('learner','admin'));
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for update to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

drop policy if exists assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated
  using ((learner_id = (select auth.uid()) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists assignments_admin on public.assignments;
create policy assignments_admin on public.assignments for all to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for select to authenticated
  using (((learner_id is null or learner_id = (select auth.uid())) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists notices_write on public.notices;
create policy notices_write on public.notices for all to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

drop policy if exists content_read on public.content_edits;
create policy content_read on public.content_edits for select to authenticated using ((select public.my_role()) in ('learner','admin'));
drop policy if exists content_admin on public.content_edits;
create policy content_admin on public.content_edits for all to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

-- Trang đăng nhập cần biết có đang mở phần tạo tài khoản không.
create or replace function public.signup_open() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select signup_open from public.settings), true) $$;
revoke execute on function public.signup_open() from public;
grant execute on function public.signup_open() to anon, authenticated;

-- Tài khoản mới giữ tên đã nhập, và chờ duyệt trừ khi admin tắt bước duyệt.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, role) values (
    new.id, coalesce(new.email, ''), left(trim(coalesce(new.raw_user_meta_data->>'name', '')), 40),
    case when coalesce((select approve_first or not signup_open from public.settings), true) then 'pending' else 'learner' end)
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Admin đặt mật khẩu tạm cho người học quên mật khẩu.
create or replace function public.admin_set_password(target uuid, new_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.my_role(), '') <> 'admin' then raise exception 'khong-co-quyen'; end if;
  if length(coalesce(new_password, '')) not between 8 and 72 then raise exception 'mat-khau-khong-hop-le'; end if;
  if not exists (select 1 from public.profiles where id = target and role = 'learner') then raise exception 'khong-phai-nguoi-hoc'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = target;
end $$;
revoke execute on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
notify pgrst, 'reload schema';
