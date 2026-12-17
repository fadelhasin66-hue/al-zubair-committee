-- Match goals and assists: one row per goal, optional assisting player.
create table if not exists public.match_goals (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete restrict,
  scorer_player_id uuid not null references public.players(id) on delete restrict,
  assist_player_id uuid references public.players(id) on delete set null,
  minute integer check (minute is null or minute between 1 and 130),
  created_at timestamptz not null default now(),
  check (assist_player_id is null or assist_player_id <> scorer_player_id)
);
create index if not exists match_goals_match_id_idx on public.match_goals(match_id);
create index if not exists match_goals_scorer_idx on public.match_goals(scorer_player_id);
create index if not exists match_goals_assist_idx on public.match_goals(assist_player_id);
alter table public.match_goals enable row level security;
drop policy if exists "Public read match goals" on public.match_goals;
create policy "Public read match goals" on public.match_goals
for select to anon, authenticated using (
  exists (select 1 from public.matches m join public.competitions c on c.id=m.competition_id
    where m.id=match_id and c.status in ('active','completed'))
);
drop policy if exists "Admins manage match goals" on public.match_goals;
create policy "Admins manage match goals" on public.match_goals
for all to authenticated using (public.is_committee_admin())
with check (public.is_committee_admin());

-- Grant table privileges; RLS policies above still control which rows can be read or changed.
grant select on public.match_goals to anon, authenticated;
grant insert, update, delete on public.match_goals to authenticated;
