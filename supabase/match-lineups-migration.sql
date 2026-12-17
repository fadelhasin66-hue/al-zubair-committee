-- Match lineups and draggable player positions on the pitch.
create table if not exists public.match_lineups (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete restrict,
  player_id uuid not null references public.players(id) on delete restrict,
  formation text not null default '4-3-3',
  position_x numeric(5,2) not null default 50 check (position_x between 0 and 100),
  position_y numeric(5,2) not null default 50 check (position_y between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, player_id)
);

create index if not exists match_lineups_match_team_idx
  on public.match_lineups(match_id, team_id);

alter table public.match_lineups enable row level security;

drop policy if exists "Public read match lineups" on public.match_lineups;
create policy "Public read match lineups" on public.match_lineups
for select to anon, authenticated using (
  exists (
    select 1
    from public.matches m
    join public.competitions c on c.id = m.competition_id
    where m.id = match_id and c.status in ('active','completed')
  )
);

drop policy if exists "Admins manage match lineups" on public.match_lineups;
create policy "Admins manage match lineups" on public.match_lineups
for all to authenticated
using (public.is_committee_admin())
with check (public.is_committee_admin());

grant select on public.match_lineups to anon, authenticated;
grant insert, update, delete on public.match_lineups to authenticated;
