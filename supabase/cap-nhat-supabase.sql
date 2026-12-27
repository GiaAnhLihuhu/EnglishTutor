-- Bản cập nhật 1: hồ sơ cá nhân. Chạy một lần trong SQL Editor. Chạy lại cũng không sao.
-- Mỗi người chỉ sửa được tên, biểu tượng và mục tiêu của chính mình. Email và quyền không đổi được từ đây.
alter table public.profiles add column if not exists avatar text not null default '';
alter table public.profiles add column if not exists goal text not null default '';

create or replace function public.update_my_profile(new_name text, new_avatar text, new_goal text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(coalesce(new_name, ''))) not between 1 and 40 then raise exception 'ten-khong-hop-le'; end if;
  if length(coalesce(new_avatar, '')) > 16 or length(coalesce(new_goal, '')) > 200 then raise exception 'qua-dai'; end if;
  update public.profiles
    set name = trim(new_name), avatar = coalesce(new_avatar, ''), goal = trim(coalesce(new_goal, ''))
    where id = auth.uid() and role in ('learner', 'admin');
  if not found then raise exception 'khong-co-quyen'; end if;
end $$;
revoke execute on function public.update_my_profile(text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text) to authenticated;
notify pgrst, 'reload schema';
-- Bản cập nhật 2: Gemini xét câu gõ trong bài. Chạy một lần trong SQL Editor. Chạy lại cũng không sao.
-- Đếm lượt Gemini xét câu gõ trong bài. Chỉ Edge Function đọc và ghi được bảng này.
create table if not exists public.typed_checks (
  id bigint generated always as identity primary key,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists typed_checks_learner_at on public.typed_checks (learner_id, at);
alter table public.typed_checks enable row level security;
revoke all on public.typed_checks from anon, authenticated;
grant select, insert, delete on public.typed_checks to service_role;
notify pgrst, 'reload schema';
