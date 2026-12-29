-- Chạy một lần trong Supabase: SQL Editor > New query > dán toàn bộ > Run.
-- Chạy lại cũng không mất dữ liệu.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'pending' check (role in ('pending','learner','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  data jsonb not null check (octet_length(data::text) < 8000)
);
create index if not exists events_learner_at on public.events (learner_id, at, id);

create table if not exists public.submissions (
  id uuid primary key,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  lesson text not null,
  kind text not null check (kind in ('write','speak')),
  prompt text not null default '',
  skills text[] not null default '{}',
  body text not null default '' check (length(body) < 5000),
  audio_path text,
  status text not null default 'pending' check (status in ('pending','pass','redo')),
  note text not null default '',
  errors jsonb not null default '[]',
  criteria text[] not null default '{}',
  -- Phần của Gemini. Chỉ Edge Function ghi được các cột này.
  ai_status text not null default 'none' check (ai_status in ('none','pass','redo','error')),
  ai_note text not null default '',
  ai_errors jsonb not null default '[]',
  ai_tries int not null default 0,
  ai_at timestamptz,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists submissions_learner on public.submissions (learner_id, created_at);

create table if not exists public.teacher_notes (
  learner_id uuid primary key references public.profiles(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);

-- Tài khoản mới luôn ở trạng thái chờ, đến khi admin cho phép.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email)
  select id, coalesce(email, '') from auth.users on conflict (id) do nothing;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() $$;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.submissions enable row level security;
alter table public.teacher_notes enable row level security;

revoke all on public.profiles, public.events, public.submissions, public.teacher_notes from anon, authenticated;
grant select on public.profiles, public.events, public.submissions, public.teacher_notes to authenticated;
grant update (name, role) on public.profiles to authenticated;
grant insert (id, learner_id, at, data) on public.events to authenticated;
grant insert (id, learner_id, lesson, kind, prompt, criteria, skills, body, audio_path) on public.submissions to authenticated;
grant update (status, note, errors, reviewed_at) on public.submissions to authenticated;
grant insert, update on public.teacher_notes to authenticated;
grant select on public.profiles to service_role;
grant select, update on public.submissions to service_role;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.my_role()) = 'admin');
drop policy if exists profiles_admin on public.profiles;
create policy profiles_admin on public.profiles for update to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using ((learner_id = (select auth.uid()) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists events_add on public.events;
create policy events_add on public.events for insert to authenticated
  with check (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner');

drop policy if exists subs_read on public.submissions;
create policy subs_read on public.submissions for select to authenticated
  using ((learner_id = (select auth.uid()) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists subs_add on public.submissions;
create policy subs_add on public.submissions for insert to authenticated
  with check (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner');
drop policy if exists subs_mark on public.submissions;
create policy subs_mark on public.submissions for update to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

drop policy if exists notes_admin on public.teacher_notes;
create policy notes_admin on public.teacher_notes for all to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

-- Kho ghi âm riêng tư, mỗi tệp tối đa 3 MB.
insert into storage.buckets (id, name, public, file_size_limit)
  values ('ghi-am', 'ghi-am', false, 3145728) on conflict (id) do nothing;
drop policy if exists ghi_am_add on storage.objects;
create policy ghi_am_add on storage.objects for insert to authenticated
  with check (bucket_id = 'ghi-am' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.my_role()) = 'learner');
drop policy if exists ghi_am_read on storage.objects;
create policy ghi_am_read on storage.objects for select to authenticated
  using (bucket_id = 'ghi-am' and ((select public.my_role()) = 'admin'
         or ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.my_role()) = 'learner')));

-- Hồ sơ cá nhân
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

-- Thẻ từ, số từ mới mỗi ngày và nút Báo lỗi
alter table public.profiles add column if not exists daily_new int not null default 10;

-- Mỗi người học có một dòng cho mỗi từ: ngày ôn tới và trạng thái nhớ.
create table if not exists public.cards (
  learner_id uuid not null references public.profiles(id) on delete cascade,
  word text not null check (length(word) between 1 and 80),
  due timestamptz not null,
  at timestamptz not null default now(),
  data jsonb not null check (octet_length(data::text) < 2000),
  primary key (learner_id, word)
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.profiles(id) on delete cascade,
  item text not null check (length(item) <= 200),
  content text not null default '' check (length(content) <= 500),
  kind text not null check (length(kind) <= 60),
  note text not null default '' check (length(note) <= 500),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.cards enable row level security;
alter table public.reports enable row level security;
revoke all on public.cards, public.reports from anon, authenticated;
grant select on public.cards, public.reports to authenticated;
grant insert (learner_id, word, due, at, data), update (due, at, data) on public.cards to authenticated;
grant insert (id, learner_id, item, content, kind, note), update (done) on public.reports to authenticated;

drop policy if exists cards_read on public.cards;
create policy cards_read on public.cards for select to authenticated
  using ((learner_id = (select auth.uid()) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists cards_add on public.cards;
create policy cards_add on public.cards for insert to authenticated
  with check (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner');
drop policy if exists cards_edit on public.cards;
create policy cards_edit on public.cards for update to authenticated
  using (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner')
  with check (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner');

drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated
  using ((learner_id = (select auth.uid()) and (select public.my_role()) = 'learner') or (select public.my_role()) = 'admin');
drop policy if exists reports_add on public.reports;
create policy reports_add on public.reports for insert to authenticated
  with check (learner_id = (select auth.uid()) and (select public.my_role()) = 'learner');
drop policy if exists reports_done on public.reports;
create policy reports_done on public.reports for update to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

-- Học trên hai máy thì giữ lần ôn mới nhất của mỗi từ.
create or replace function public.save_cards(cards_in jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.cards as c (learner_id, word, due, at, data)
    select (select auth.uid()), r->>'word', (r->>'due')::timestamptz, least((r->>'at')::timestamptz, now()), r->'data'
    from jsonb_array_elements(cards_in) r
  on conflict (learner_id, word) do update set due = excluded.due, at = excluded.at, data = excluded.data
    where c.at <= excluded.at
$$;
revoke execute on function public.save_cards(jsonb) from public, anon;
grant execute on function public.save_cards(jsonb) to authenticated;

create or replace function public.set_daily_new(n int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if n is null or n not between 0 and 50 then raise exception 'so-khong-hop-le'; end if;
  update public.profiles set daily_new = n where id = auth.uid() and role = 'learner';
  if not found then raise exception 'khong-co-quyen'; end if;
end $$;
revoke execute on function public.set_daily_new(int) from public, anon;
grant execute on function public.set_daily_new(int) to authenticated;
notify pgrst, 'reload schema';
