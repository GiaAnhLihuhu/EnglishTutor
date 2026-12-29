-- Bản cập nhật 3: thẻ từ, số từ mới mỗi ngày và nút Báo lỗi. Chạy một lần trong SQL Editor. Chạy lại cũng không mất dữ liệu.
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
