-- Public best-player voting: one vote per browser token for each completed match.
create table if not exists public.match_player_votes (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  voter_token uuid not null,
  created_at timestamptz not null default now(),
  unique (match_id, voter_token)
);

create index if not exists match_player_votes_match_player_idx
  on public.match_player_votes(match_id, player_id);

alter table public.match_player_votes enable row level security;

revoke all on public.match_player_votes from anon, authenticated;
grant usage on schema public to anon, authenticated;

create or replace function public.cast_match_player_vote(
  p_match_id uuid,
  p_player_id uuid,
  p_voter_token uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_player_team_id uuid;
begin
  if p_voter_token is null then
    raise exception 'رمز التصويت غير صالح';
  end if;

  select home_team_id, away_team_id, status
    into v_match
  from public.matches
  where id = p_match_id;

  if not found then
    raise exception 'المباراة غير موجودة';
  end if;

  if v_match.status <> 'completed' then
    raise exception 'التصويت متاح بعد انتهاء المباراة فقط';
  end if;

  select team_id into v_player_team_id
  from public.players
  where id = p_player_id;

  if not found or v_player_team_id not in (v_match.home_team_id, v_match.away_team_id) then
    raise exception 'اللاعب لا ينتمي إلى أحد فريقي المباراة';
  end if;

  insert into public.match_player_votes(match_id, player_id, voter_token)
  values (p_match_id, p_player_id, p_voter_token);
exception
  when unique_violation then
    raise exception 'سبق أن صوّتت لهذه المباراة من هذا الجهاز';
end;
$$;

create or replace function public.get_match_player_vote_results(p_match_id uuid)
returns table(player_id uuid, player_name text, vote_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, count(v.id)::bigint
  from public.match_player_votes v
  join public.players p on p.id = v.player_id
  where v.match_id = p_match_id
  group by p.id, p.full_name
  order by count(v.id) desc, p.full_name asc;
$$;

revoke all on function public.cast_match_player_vote(uuid, uuid, uuid) from public;
revoke all on function public.get_match_player_vote_results(uuid) from public;
grant execute on function public.cast_match_player_vote(uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.get_match_player_vote_results(uuid) to anon, authenticated;
