create function nhf_private.edit_live_keeper_shot(mid uuid, rev integer, shot_seq integer, patch jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 t uuid;
 s nhf_private.live_sessions;
 shot_index integer;
 outcome text:=patch->>'kind';
 keeper_ref text:=nullif(trim(patch->>'keeper'),'');
 coordinates jsonb;
begin
 select team into t from public.beta_matches where id=mid;
 if auth.uid() is null or t is null or not nhf_private.coaches(t) then
  raise exception 'Trenertilgang til kampen kreves';
 end if;
 select * into s from nhf_private.live_sessions where match_id=mid for update;
 if not found or s.version is distinct from rev then raise exception 'Kampen er endret. Hent nye hendelser før du lagrer.'; end if;
 if s.status not in ('running','paused') then raise exception 'Keeperrapporten er avsluttet.'; end if;
 if jsonb_typeof(patch) is distinct from 'object' or pg_column_size(patch)>1000
  or coalesce(outcome,'') not in ('goal','save','wide','block') or keeper_ref is null or char_length(keeper_ref)>100 then
  raise exception 'Velg en keeper og et gyldig utfall.';
 end if;
 if outcome in ('goal','save') then
  if jsonb_typeof(patch->'x') is distinct from 'number' or jsonb_typeof(patch->'y') is distinct from 'number' then
   raise exception 'Velg treffpunktet i målet.';
  end if;
  if (patch->>'x')::numeric not between 0 and 100 or (patch->>'y')::numeric not between 0 and 100 then
   raise exception 'Velg treffpunktet i målet.';
  end if;
  coordinates:=jsonb_build_object('x',patch->'x','y',patch->'y');
 else
  coordinates:='{"x":null,"y":null}'::jsonb;
 end if;
 select (ordinality-1)::integer into shot_index from jsonb_array_elements(s.events) with ordinality as log(event,ordinality)
  where event->'seq'=to_jsonb(shot_seq) and event->>'side'='opp' and event->>'kind' in ('goal','save','wide','block');
 if not found then raise exception 'Fant ikke skuddet i kampens keeperlogg.'; end if;
 update nhf_private.live_sessions set version=s.version+1,
  events=jsonb_set(s.events,array[shot_index::text],(s.events->shot_index)||jsonb_build_object('kind',outcome,'keeper',keeper_ref)||coordinates)
  where match_id=mid;
 return nhf_private.live_match(mid,'read',0,'{}');
end $$;

create function public.beta_live_keeper_shot_edit(mid uuid, rev integer, shot_seq integer, patch jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select nhf_private.edit_live_keeper_shot(mid,rev,shot_seq,patch)
$$;
revoke all on function nhf_private.edit_live_keeper_shot(uuid,integer,integer,jsonb),
 public.beta_live_keeper_shot_edit(uuid,integer,integer,jsonb) from public,anon;
grant execute on function nhf_private.edit_live_keeper_shot(uuid,integer,integer,jsonb),
 public.beta_live_keeper_shot_edit(uuid,integer,integer,jsonb) to authenticated;
