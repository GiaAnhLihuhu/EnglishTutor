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
