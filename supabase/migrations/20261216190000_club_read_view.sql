create table nhf_private.club_team_view_audit (
  account uuid references auth.users(id) on delete set null,
  team uuid,
  viewed_at timestamptz not null default now()
);
alter table nhf_private.club_team_view_audit enable row level security;
revoke all on nhf_private.club_team_view_audit from public, anon, authenticated;

create function nhf_private.club_team_view(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  team_name text;
begin
  if not exists (
    select from nhf_private.club_admins a
    join public.beta_members m on m.id = a.account and m.role = 'coach'
    join auth.sessions s on s.user_id = a.account and s.id = nhf_private.club_session_id()
    where a.account = actor
  ) then
    raise exception 'Klubbadministrator kreves' using errcode = '42501';
  end if;

  if target is null then
    return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name, t.id)
      from public.beta_teams t), '[]'::jsonb);
  end if;

  select name into team_name from public.beta_teams where id = target;
  if not found then raise exception 'Laget finnes ikke'; end if;
  insert into nhf_private.club_team_view_audit (account, team) values (actor, target);

  return jsonb_build_object(
    'name', team_name,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role) order by m.name, m.id)
      from public.beta_members m where m.squad = target
      or exists(select from nhf_private.extra_coaches c where c.coach = m.id and c.team = target)), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'day', g.day, 'opponent', g.opponent,
      'home', g.home, 'away', g.away, 'competition', g.competition, 'score', g.score, 'completed', g.completed)
      order by g.day desc, g.start_time desc, g.id)
      from public.beta_matches g where g.team = target and (
        g.registration is null or exists (
          select from public.beta_team_seasons r
          join nhf_private.active_seasons s on s.team = r.team and s.season = r.season
          where r.id = g.registration and r.team = target and r.ended_at is null
        )
      )), '[]'::jsonb)
  );
end;
$$;

create function public.beta_club_team_view(target uuid default null) returns jsonb
language sql security invoker set search_path = '' as $$
  select nhf_private.club_team_view(target)
$$;
revoke all on function nhf_private.club_team_view(uuid), public.beta_club_team_view(uuid) from public, anon, authenticated;
grant execute on function nhf_private.club_team_view(uuid), public.beta_club_team_view(uuid) to authenticated;
