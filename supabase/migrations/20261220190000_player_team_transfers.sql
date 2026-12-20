alter table public.beta_focus_members
  drop constraint beta_focus_members_athlete_squad_member_role_fkey,
  add foreign key (athlete) references auth.users(id) on delete cascade;
create trigger active_focus_recipient before insert or update of athlete, squad
  on public.beta_focus_members for each row execute function nhf_private.active_recipient();

create table nhf_private.player_team_transfers (
  id uuid primary key default gen_random_uuid(),
  player uuid not null references auth.users(id) on delete cascade,
  source_team uuid not null references public.beta_teams(id),
  target_team uuid not null references public.beta_teams(id),
  player_name text not null,
  status text not null default 'pending' check (status in ('pending','approved','declined','withdrawn')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  check (source_team <> target_team)
);
create unique index player_one_pending_transfer on nhf_private.player_team_transfers(player) where status='pending';
create index player_transfers_target on nhf_private.player_team_transfers(target_team, requested_at desc);
alter table nhf_private.player_team_transfers enable row level security;
revoke all on nhf_private.player_team_transfers from public,anon,authenticated;

create function nhf_private.player_transfer(action text, credential text, team uuid, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  member public.beta_members;
  request nhf_private.player_team_transfers;
  destination uuid;
  allowed boolean := false;
begin
  if actor is null then raise exception 'Logg inn først'; end if;
  if action in ('mine','preview','submit','withdraw') then
    select * into member from public.beta_members where id=actor and role='athlete';
    if not found then raise exception 'Spillerkonto kreves'; end if;
  elsif action in ('inbox','approve','decline') then
    allowed := coalesce(nhf_private.admin_of(team),false);
    if not allowed then raise exception 'Lagadministrator kreves'; end if;
  else raise exception 'Ugyldig handling';
  end if;

  if action in ('preview','submit') then
    if credential ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      select l.team into destination from nhf_private.application_links l
      where l.token=credential::uuid and l.expires>now() and l.role='athlete' for share;
      if destination is null then
        select i.team into destination from nhf_private.invites i join auth.users u
          on u.id=actor and lower(u.email)=lower(i.email) and u.email_confirmed_at is not null
        where i.token=credential::uuid and i.expires>now() and i.role='athlete' for share of i;
      end if;
    else
      select c.team into destination from nhf_private.join_codes c
      where c.code=upper(trim(credential)) and c.expires>now() for share;
    end if;
    if destination is null then raise exception 'Koden eller invitasjonen er ugyldig eller utløpt'; end if;
    if action='submit' then
      select * into strict member from public.beta_members where id=actor and role='athlete' for update;
      if destination is distinct from team then raise exception 'Kontroller mottakerlaget på nytt'; end if;
    end if;
    if member.squad is null or member.squad=destination then raise exception 'Velg et annet lag'; end if;
    if action='preview' then
      return (select jsonb_build_object('id',id,'name',name) from public.beta_teams where id=destination);
    end if;
    insert into nhf_private.player_team_transfers(player,source_team,target_team,player_name)
      values(actor,member.squad,destination,member.name)
      on conflict (player) where status='pending' do nothing;
    if not found then raise exception 'Du har allerede en søknad til behandling'; end if;
    return null;
  end if;

  if action in ('approve','decline','withdraw') then
    select * into request from nhf_private.player_team_transfers r
      where r.id=request_id and r.status='pending' and
        ((action='withdraw' and r.player=actor) or (allowed and r.target_team=team))
      for update;
    if not found then raise exception 'Fant ingen åpen søknad til behandling'; end if;
    if action='approve' then
      update public.beta_members set squad=request.target_team
        where id=request.player and role='athlete' and squad=request.source_team;
      if not found then raise exception 'Spillerens lagtilhørighet er endret'; end if;
    end if;
    update nhf_private.player_team_transfers set status=case action
      when 'approve' then 'approved' when 'decline' then 'declined' else 'withdrawn' end,
      decided_at=now(),decided_by=actor where id=request.id;
    return null;
  end if;

  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'player',r.player_name,'source',s.name,'target',t.name,
    'status',r.status,'requestedAt',r.requested_at) order by r.requested_at desc),'[]'::jsonb)
    from nhf_private.player_team_transfers r
    join public.beta_teams s on s.id=r.source_team
    join public.beta_teams t on t.id=r.target_team
    where (action='mine' and r.player=actor) or (action='inbox' and r.target_team=team));
end $$;

create function public.beta_player_transfer(action text, credential text default null, team uuid default null, request_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
  select nhf_private.player_transfer(action,credential,team,request_id)
$$;
revoke all on function nhf_private.player_transfer(text,text,uuid,uuid),public.beta_player_transfer(text,text,uuid,uuid)
  from public,anon,authenticated;
grant execute on function nhf_private.player_transfer(text,text,uuid,uuid),public.beta_player_transfer(text,text,uuid,uuid)
  to authenticated;
