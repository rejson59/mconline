-- Multiplayer polish: PvP gains server-side clamping and rate limiting, mob
-- ownership stops flapping, delivered mob hits are consumed, the inbox poll
-- keeps its lock but sheds the revision scans and stays world-scoped, and
-- pickup receipts are validated and capped. Additive migration (no resets).

do $$
begin
  if to_regclass('public.mconline_members') is not null and to_regclass('public.mconline_messages') is not null then
    execute $fn$
      create or replace function public.mconline_poll(p_account uuid, p_session text, p_world text, p_presence jsonb, p_messages jsonb, p_since bigint default 0)
      returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $body$
      declare
        m public.mconline_members%rowtype;
        msgs jsonb;
        roster jsonb;
        head bigint;
        msg jsonb;
        at timestamptz;
        block_rev bigint := 0;
        plot_rev text := '0';
        drop_rev text := '0';
      begin
        -- Revision cursors read only block/plot/drop tables: compute them
        -- BEFORE the inbox lock so the serialized window covers just the
        -- insert+read critical section, not the world's revision scans.
        if to_regclass('public.blockcraft_blocks') is not null then
          select coalesce(max(version), 0) into block_rev from public.blockcraft_blocks where world = p_world;
        end if;
        if to_regclass('public.blockcraft_plots') is not null then
          select count(*)::text || ':' || coalesce(max(updated_at)::text, '0') || ':' || coalesce(max(cx)::text, '0') || ':' || coalesce(max(cz)::text, '0')
            into plot_rev from public.blockcraft_plots where world = p_world;
        end if;
        if to_regclass('public.blockcraft_drops') is not null then
          select count(*)::text || ':' || coalesce(max(expires_at)::text, '0') || ':' || coalesce(count(claimed_by)::text, '0')
            into drop_rev from public.blockcraft_drops where world = p_world and not acknowledged;
        end if;
        perform pg_advisory_xact_lock(hashtextextended('mconline-inbox:' || p_world, 0));
        select * into m from public.mconline_members where account = p_account for update;
        at := clock_timestamp();
        if not found or m.session is distinct from p_session or m.world is distinct from p_world or m.lease_until is null or m.lease_until <= at then
          raise exception 'Sesja gry wygasła.';
        end if;
        if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) > 40 or octet_length(p_messages::text) > 65536 then
          raise exception 'Zbyt wiele wiadomości.';
        end if;
        update public.mconline_members
          set lease_until = at + interval '120 seconds',
              presence = jsonb_build_object('id', m.pid, 'name', m.username, 'hue', p_presence->'hue', 'skin', left(p_presence->>'skin', 24))
          where account = p_account;
        delete from public.mconline_messages where world = p_world and created_at < at - interval '2 minutes';
        for msg in select value from jsonb_array_elements(p_messages) loop
          if msg->>'t' not in ('pos', 'edits', 'drops', 'pvp', 'chat', 'tpa', 'bye', 'trade', 'sign') or msg->>'t' is null then
            raise exception 'Nieprawidłowa wiadomość.';
          end if;
          if coalesce(msg->>'_mid', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
            raise exception 'Nieprawidłowy numer wiadomości.';
          end if;
          insert into public.mconline_messages(world, sender, message_id, payload)
            values(p_world, m.pid, msg->>'_mid', msg || jsonb_build_object('from', m.pid, 'name', m.username))
            on conflict do nothing;
        end loop;
        select coalesce(jsonb_agg(jsonb_build_object('id', id, 'payload', payload) order by id), '[]'), coalesce(max(id), p_since) into msgs, head from
          (select id, payload from public.mconline_messages where world = p_world and id > p_since order by id limit 512) q;
        select coalesce(jsonb_object_agg(pid, jsonb_build_array(presence)), '{}') into roster
          from public.mconline_members where world = p_world and lease_until > at and presence <> '{}'::jsonb;
        return jsonb_build_object(
          'messages', msgs,
          'cursor', head,
          'presence', roster,
          'block_rev', block_rev,
          'plot_rev', plot_rev,
          'drop_rev', drop_rev
        );
      end $body$;
    $fn$;
  end if;
end $$;

create or replace function public.mconline_mobs(p_account uuid,p_username text,p_session text,p_world text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare m jsonb; q jsonb; r public.mconline_mob_regions%rowtype; u jsonb; h jsonb; rows jsonb:='[]'; hits jsonb; changes jsonb:='[]'; edits jsonb; pos jsonb:=p_args->'position'; best text; valid boolean:=true;
begin
 m:=public.mconline_member_v2(p_account,p_username,p_session,p_world,'touch',null);
 if jsonb_typeof(p_args->'regions') is distinct from 'array' or jsonb_array_length(p_args->'regions')>9 or jsonb_typeof(p_args->'updates') is distinct from 'array' or jsonb_array_length(p_args->'updates')>9 or octet_length(p_args::text)>500000 then raise exception 'Nieprawidłowe regiony.'; end if;
 if coalesce(pos->>'d','') not in ('o','n') or pos->>'x' is null or pos->>'z' is null or abs((pos->>'x')::numeric)>1000000 or abs((pos->>'z')::numeric)>1000000 then raise exception 'Nieprawidłowy widz.';end if;
 insert into public.mconline_mob_viewers values(p_world,m->>'pid',pos->>'d',(pos->>'x')::float8,(pos->>'z')::float8,clock_timestamp()) on conflict(world,pid) do update set dim=excluded.dim,x=excluded.x,z=excluded.z,seen=excluded.seen;
 delete from public.mconline_mob_viewers where world=p_world and seen<now()-interval '1 minute';
 -- A multi-region tick is all-or-nothing (including cross-cell explosions).
 for u in select value from jsonb_array_elements(p_args->'updates') loop
  select * into r from public.mconline_mob_regions where world=p_world and dim=u->>'d' and x=(u->>'x')::int and z=(u->>'z')::int for update;
  if not found or r.owner is distinct from m->>'pid' or r.lease_until<=clock_timestamp() or r.epoch is distinct from (u->>'epoch')::bigint or r.revision is distinct from (u->>'revision')::bigint then valid:=false;end if;
 end loop;
 for u in select value from jsonb_array_elements(p_args->'updates') loop
  select * into r from public.mconline_mob_regions where world=p_world and dim=u->>'d' and x=(u->>'x')::int and z=(u->>'z')::int for update;
  if valid and found and r.owner=m->>'pid' and r.lease_until>clock_timestamp() and r.epoch=(u->>'epoch')::bigint and r.revision=(u->>'revision')::bigint then
   perform public.mconline_validate_mobs(u->'mobs');
   update public.mconline_mob_regions set mobs=u->'mobs',revision=revision+1 where world=p_world and dim=r.dim and x=r.x and z=r.z;
   perform public.mconline_mob_drops(p_world,m->>'pid',r.dim,coalesce(u->'drops','[]'));
   if jsonb_array_length(coalesce(u->'hits','[]'))>128 then raise exception 'Za wiele trafień.';end if;
   for h in select value from jsonb_array_elements(coalesce(u->'hits','[]')) loop
    if coalesce(h->>'uid','') !~ '^[a-zA-Z0-9_:-]{1,160}$' or coalesce((h->>'damage')::numeric,0) not between 0 and 30 then raise exception 'Nieprawidłowe obrażenia.'; end if;
    insert into public.mconline_mob_hits values(p_world,h->>'uid',h->>'target',h||jsonb_build_object('at',extract(epoch from clock_timestamp())*1000),now()) on conflict do nothing;
   end loop;
   changes:=changes||public.mconline_mob_edits(p_world,m,coalesce(u->'edits','[]'));
  end if;
 end loop;
 for q in select value from jsonb_array_elements(p_args->'regions') loop
  if q->>'d' is distinct from pos->>'d' or abs((q->>'x')::int-floor((pos->>'x')::float8/128))>1 or abs((q->>'z')::int-floor((pos->>'z')::float8/128))>1 or coalesce(q->>'d','') not in ('o','n') or abs((q->>'x')::bigint)>8000 or abs((q->>'z')::bigint)>8000 then raise exception 'Poza światem.'; end if;
  insert into public.mconline_mob_regions(world,dim,x,z) values(p_world,q->>'d',(q->>'x')::int,(q->>'z')::int) on conflict do nothing;
  select * into r from public.mconline_mob_regions where world=p_world and dim=q->>'d' and x=(q->>'x')::int and z=(q->>'z')::int for update;
  select pid into best from public.mconline_mob_viewers where world=p_world and dim=r.dim and seen>clock_timestamp()-interval '3 seconds' and abs(floor(x/128)-r.x)<=1 and abs(floor(z/128)-r.z)<=1 order by power(x-(r.x*128+64),2)+power(z-(r.z*128+64),2),pid limit 1;
  -- Ownership is sticky: only an owner that left its halo (or an expired
  -- lease) loses the region. Ping-ponging nearest-viewer steals used to
  -- bump the epoch on every pass and invalidate the new owner's tick.
  if r.owner is null or r.lease_until<=clock_timestamp() or not exists(
     select 1 from public.mconline_mob_viewers v where v.world=p_world and v.pid=r.owner
       and v.seen>clock_timestamp()-interval '3 seconds' and abs(floor(v.x/128)-r.x)<=1 and abs(floor(v.z/128)-r.z)<=1) then
   update public.mconline_mob_regions set owner=coalesce(best,m->>'pid'),epoch=epoch+1,lease_until=clock_timestamp()+interval '5 seconds' where world=p_world and dim=r.dim and x=r.x and z=r.z returning * into r;
  elsif r.owner=m->>'pid' then
   update public.mconline_mob_regions set lease_until=clock_timestamp()+interval '5 seconds' where world=p_world and dim=r.dim and x=r.x and z=r.z returning * into r;
  end if;
  rows:=rows||jsonb_build_array(jsonb_build_object('d',r.dim,'x',r.x,'z',r.z,'revision',r.revision,'epoch',r.epoch,'owner',r.owner,'mobs',r.mobs));
 end loop;
 delete from public.mconline_mob_hits where world=p_world and created_at<now()-interval '30 seconds';
 select coalesce(jsonb_agg(payload),'[]') into hits from public.mconline_mob_hits where world=p_world and target=m->>'pid';
 -- Delivered hits are consumed, not merely swept 30 s later.
 delete from public.mconline_mob_hits where world=p_world and target=m->>'pid';
 -- Read back attempted terrain even on a stale replay. The client can then
 -- reconcile speculative PRIVATE legacy furnace/anvil/brewing caches without
 -- guessing whether a lost first response committed their destruction.
 select coalesce(jsonb_agg(jsonb_build_object('d',b.dim,'x',b.x,'y',b.y,'z',b.z,'id',b.block)),'[]') into changes from public.blockcraft_blocks b join (
  select distinct e.d,e.x,e.y,e.z from jsonb_array_elements(p_args->'updates') ticks(payload) cross join lateral jsonb_to_recordset(coalesce(ticks.payload->'edits','[]')) as e(d text,x int,y int,z int)
 ) e on b.world=p_world and b.dim=e.d and b.x=e.x and b.y=e.y and b.z=e.z;
 return jsonb_build_object('regions',rows,'hits',hits,'edits',changes);
end $$;

create or replace function public.mconline_mob_action(p_account uuid,p_username text,p_session text,p_world text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare m jsonb; ref jsonb:=p_args->'ref'; r public.mconline_mob_regions%rowtype; previous public.blockcraft_players%rowtype; ok boolean; saved jsonb; edits jsonb:='[]'; p jsonb:=p_args->'profile';
begin
 m:=public.mconline_member_v2(p_account,p_username,p_session,p_world,'touch',null);
 -- Same lazy tombstone pruning as the chest path.
 delete from public.mconline_chest_operations where world=p_world and created_at<now()-interval '7 days';
 select * into previous from public.blockcraft_players where world=p_world and pid=m->>'pid' for update;
 select * into r from public.mconline_mob_regions where world=p_world and dim=ref->>'d' and x=(ref->>'x')::int and z=(ref->>'z')::int for update;
 if coalesce(p_args->>'id','') !~ '^[a-f0-9-]{36}$' or coalesce(p_args->>'op','') not in ('commit','cancel') then raise exception 'Nieprawidłowa operacja.'; end if;
 select committed into ok from public.mconline_chest_operations where world=p_world and pid=m->>'pid' and operation=p_args->>'id';
 if not found then
  ok:=p_args->>'op'='commit' and r.world is not null and r.revision=(p_args->>'revision')::bigint and previous.updated_at is not distinct from (p->>'mconline_base')::timestamptz;
  if ok then
   perform public.mconline_validate_mobs(p_args->'mobs');
   saved:=public.mconline_profile(p_account,p_username,p_session,p_world,p,true,(p->>'mconline_base')::timestamptz,p_args->>'id',false)->0;
   update public.mconline_mob_regions set mobs=p_args->'mobs',revision=revision+1 where world=p_world and dim=r.dim and x=r.x and z=r.z returning * into r;
   perform public.mconline_mob_drops(p_world,m->>'pid',r.dim,coalesce(p_args->'drops','[]'));
   edits:=public.mconline_mob_edits(p_world,m,coalesce(p_args->'edits','[]'));
  end if;
  insert into public.mconline_chest_operations values(p_world,m->>'pid',p_args->>'id',coalesce(ok,false));
 end if;
 select to_jsonb(a) into saved from public.blockcraft_players a where world=p_world and pid=m->>'pid';
 return jsonb_build_object('committed',coalesce(ok,false),'profile',saved,'edits',edits,'region',jsonb_build_object('d',r.dim,'x',r.x,'z',r.z,'revision',r.revision,'epoch',r.epoch,'owner',r.owner,'mobs',r.mobs));
end $$;

create or replace function public.mconline_profile(
  p_account uuid, p_username text, p_session text, p_world text, p_profile jsonb,
  p_guard boolean default false, p_expected timestamptz default null, p_save text default null, p_leave boolean default false
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,extensions as $$
declare
  member jsonb;
  previous public.blockcraft_players%rowtype;
  next public.blockcraft_players%rowtype;
  stamp timestamptz;
  inv_json jsonb;
  armor_json jsonb;
begin
  member := public.mconline_member_v2(p_account, p_username, p_session, p_world, 'touch', null);
  select * into previous from public.blockcraft_players where world = p_world and pid = member->>'pid' for update;
  if p_save is not null and previous.save_id = p_save then
    if p_leave then perform public.mconline_member_v2(p_account, p_username, p_session, p_world, 'leave', null); end if;
    return jsonb_build_array(to_jsonb(previous));
  end if;
  if p_guard and previous.updated_at is distinct from p_expected then
    raise exception 'Zapis ekwipunku zmienił się. Kopia lokalna została zachowana.' using errcode = 'P0410';
  end if;
  inv_json := (p_profile->>'inv')::jsonb;
  armor_json := (p_profile->>'armor')::jsonb;
  if jsonb_typeof(inv_json) is distinct from 'array' or jsonb_typeof(armor_json) is distinct from 'array' then
    raise exception 'Nieprawidłowy zapis ekwipunku.';
  end if;
  perform public.mconline_validate_stacks(inv_json, 48);
  perform public.mconline_validate_stacks(armor_json, 4);
  -- Pickup receipts ride inv[48]: validate the ids and cap the tail to the
  -- most recent 200 so profiles cannot grow without bound.
  if jsonb_typeof(inv_json->48) = 'array' then
    if exists(select 1 from jsonb_array_elements_text(inv_json->48) e where e !~ '^[A-Za-z0-9_:-]{1,160}$') then
      raise exception 'Nieprawidłowe potwierdzenia odbioru.';
    end if;
    if jsonb_array_length(inv_json->48) > 200 then
      inv_json := jsonb_set(inv_json, '{48}', (
        select coalesce(jsonb_agg(value order by ord), '[]'::jsonb)
        from jsonb_array_elements(inv_json->48) with ordinality a(value, ord)
        where ord > jsonb_array_length(inv_json->48) - 200));
      p_profile := jsonb_set(p_profile, '{inv}', to_jsonb(inv_json::text));
    end if;
  elsif inv_json->48 is not null and jsonb_typeof(inv_json->48) is distinct from 'null' then
    raise exception 'Nieprawidłowe potwierdzenia odbioru.';
  end if;
  stamp := greatest(clock_timestamp(), coalesce(previous.updated_at, 'epoch') + interval '1 microsecond');
  select * into next from jsonb_populate_record(null::public.blockcraft_players,
    jsonb_build_object('x', 0, 'y', 70, 'z', 0, 'yaw', 0, 'pitch', 0, 'health', 20, 'hunger', 20, 'xp', 0, 'skin', '', 'dim', 'o') ||
    p_profile || jsonb_build_object('world', p_world, 'pid', member->>'pid', 'name', member->>'username', 'updated_at', stamp, 'save_id', coalesce(p_save, extensions.gen_random_uuid()::text)));
  insert into public.blockcraft_players select next.*
  on conflict(world, pid) do update set
    name = excluded.name, skin = excluded.skin, x = excluded.x, y = excluded.y, z = excluded.z, dim = excluded.dim,
    yaw = excluded.yaw, pitch = excluded.pitch, health = excluded.health, hunger = excluded.hunger, xp = excluded.xp,
    inv = excluded.inv, armor = excluded.armor, updated_at = excluded.updated_at, save_id = excluded.save_id
  returning * into next;
  if p_leave then perform public.mconline_member_v2(p_account, p_username, p_session, p_world, 'leave', null); end if;
  return jsonb_build_array(to_jsonb(next));
end $$;

-- Server-authoritative PvP entry: every remote hit is clamped to the same
-- bounds validCombat() enforces client-side and rate limited per sender, then
-- stamped and inserted into the inbox under the same advisory lock mconline_poll
-- uses (a committed poll cursor must never skip a not-yet-committed packet).
create or replace function public.mconline_pvp(p_account uuid,p_username text,p_session text,p_world text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,extensions as $$
declare
 m jsonb; hit jsonb:=p_args->'hit'; v jsonb; n numeric; len numeric;
 now_ms numeric:=extract(epoch from clock_timestamp())*1000;
begin
 m:=public.mconline_member_v2(p_account,p_username,p_session,p_world,'touch',null);
 if jsonb_typeof(hit) is distinct from 'object' then raise exception 'Nieprawidłowe trafienie.'; end if;
 if coalesce(p_args->>'to','')='' or length(p_args->>'to')>160 then raise exception 'Nieprawidłowy cel.'; end if;
 if coalesce(hit->>'uid','') !~ '^[A-Za-z0-9_:-]{1,160}$' or hit->>'kind' not in ('melee','arrow') or hit->>'d' not in ('o','n') then
  raise exception 'Nieprawidłowe trafienie.';
 end if;
 n:=(hit->>'weapon')::numeric;
 if n is null or n<>trunc(n) or n not between 0 and 65535 then raise exception 'Nieprawidłowa broń.'; end if;
 n:=coalesce((hit->>'sharpness')::numeric,0);
 if n<>trunc(n) or n not between 0 and 5 then raise exception 'Nieprawidłowe zaklęcia.'; end if;
 n:=coalesce((hit->>'knockback')::numeric,0);
 if n<>trunc(n) or n not between 0 and 2 then raise exception 'Nieprawidłowe odrzucenie.'; end if;
 if jsonb_typeof(hit->'sprint') is distinct from 'boolean' or jsonb_typeof(hit->'strength') is distinct from 'boolean' then
  raise exception 'Nieprawidłowe trafienie.';
 end if;
 for v in select hit->'origin' union all select hit->'direction' loop
  if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)<>3 or
     exists(select 1 from jsonb_array_elements(v) a where jsonb_typeof(a)<>'number' or abs(a::text::numeric)>1000000) then
   raise exception 'Nieprawidłowy wektor trafienia.';
  end if;
 end loop;
 len:=sqrt(power((hit->'direction'->>0)::numeric,2)+power((hit->'direction'->>1)::numeric,2)+power((hit->'direction'->>2)::numeric,2));
 if abs(len-1)>=0.01 then raise exception 'Nieprawidłowy kierunek trafienia.'; end if;
 n:=(hit->>'at')::numeric;
 if n is null or abs(now_ms-n)>2500 then raise exception 'Nieaktualne trafienie.'; end if;
 if hit->>'kind'='arrow' then
  n:=(hit->>'speed')::numeric;
  if n is null or n not between 22 and 48 then raise exception 'Nieprawidłowa prędkość strzały.'; end if;
  n:=(hit->>'power')::numeric;
  if n is null or n<=0 or n>22.5 then raise exception 'Nieprawidłowa moc strzały.'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('mconline-inbox:' || p_world, 0));
 if (select count(*) from public.mconline_messages
     where world=p_world and sender=m->>'pid' and payload->>'t'='pvp'
       and created_at>clock_timestamp()-interval '2 seconds')>=12 then
  raise exception 'Zbyt wiele trafień.';
 end if;
 insert into public.mconline_messages(world,sender,message_id,payload)
  values(p_world,m->>'pid',hit->>'uid',
   jsonb_build_object('t','pvp','to',p_args->>'to','hit',hit) || jsonb_build_object('from',m->>'pid','name',m->>'username'))
  on conflict do nothing;
 return jsonb_build_object('ok',true);
end $$;
-- Poll/replay hot paths: world-scoped inbox cleanup and cursor reads, the PvP
-- rate window, and the block_rev max() must all be index-supported.
do $$
begin
 if to_regclass('public.mconline_messages') is not null then
  create index if not exists mconline_messages_world_created on public.mconline_messages(world, created_at);
  create index if not exists mconline_messages_sender_created on public.mconline_messages(world, sender, created_at);
 end if;
 if to_regclass('public.blockcraft_blocks') is not null then
  create index if not exists blockcraft_blocks_world_version on public.blockcraft_blocks(world, version);
 end if;
end $$;

revoke all on function public.mconline_pvp(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.mconline_pvp(uuid,text,text,text,jsonb) to service_role;
