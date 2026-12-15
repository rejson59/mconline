-- Security hardening, item conservation validation, polling lease renewal,
-- and table growth/index fixes. Safe additive migration (no data resets).

-- 1. Strict stack validator: prevents negative/zero/fractional/oversized stack counts
--    and malformed stack objects from bypassing conservation checks or poisoning profiles.
create or replace function public.mconline_validate_stacks(p_slots jsonb, p_max_slots integer default 48)
returns void language plpgsql immutable set search_path=pg_catalog,public as $$
declare
  item jsonb;
  n numeric;
begin
  if jsonb_typeof(p_slots) is distinct from 'array' then
    raise exception 'Nieprawidłowa tablica slotów.';
  end if;
  for item in
    select value from jsonb_array_elements(p_slots) with ordinality a(value, ord)
    where ord <= p_max_slots
  loop
    if jsonb_typeof(item) = 'null' then
      continue;
    end if;
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Nieprawidłowy przedmiot w ekwipunku.';
    end if;
    if jsonb_typeof(item->'id') is distinct from 'number' or jsonb_typeof(item->'count') is distinct from 'number' then
      raise exception 'Nieprawidłowe pola przedmiotu.';
    end if;
    n := (item->>'id')::numeric;
    if n is null or n <> trunc(n) or n not between 1 and 65535 then
      raise exception 'Nieprawidłowy identyfikator przedmiotu.';
    end if;
    n := (item->>'count')::numeric;
    if n is null or n <> trunc(n) or n not between 1 and 64 then
      raise exception 'Nieprawidłowa liczba przedmiotów.';
    end if;
    if item ? 'dur' and (jsonb_typeof(item->'dur') is distinct from 'number' or (item->>'dur')::numeric < 0) then
      raise exception 'Nieprawidłowa wytrzymałość przedmiotu.';
    end if;
    if item ? 'ench' and jsonb_typeof(item->'ench') is distinct from 'object' then
      raise exception 'Nieprawidłowe zaklęcia przedmiotu.';
    end if;
    if item ? 'name' and (jsonb_typeof(item->'name') is distinct from 'string' or length(item->>'name') > 64) then
      raise exception 'Nieprawidłowa nazwa przedmiotu.';
    end if;
  end loop;
end $$;

-- 2. Harden mconline_item_totals: reject negative/zero/non-integer/oversized counts.
create or replace function public.mconline_item_totals(p_inv jsonb, p_armor jsonb, p_slots jsonb, p_drops jsonb default '[]')
returns jsonb language plpgsql immutable set search_path=pg_catalog,public as $$
declare
  result jsonb;
  drop_stacks jsonb;
begin
  perform public.mconline_validate_stacks(p_inv, 48);
  perform public.mconline_validate_stacks(p_armor, 4);
  perform public.mconline_validate_stacks(p_slots, 27);
  if jsonb_typeof(p_drops) is distinct from 'array' then
    raise exception 'Nieprawidłowe dropy.';
  end if;
  select coalesce(jsonb_agg(value->'stack'), '[]'::jsonb) into drop_stacks from jsonb_array_elements(p_drops);
  perform public.mconline_validate_stacks(drop_stacks, 128);
  select coalesce(jsonb_object_agg(item, total), '{}'::jsonb) into result from (
    select (v - 'count')::text as item, sum((v->>'count')::numeric) as total from (
      select value as v from jsonb_array_elements(p_inv) with ordinality a(value, n) where n <= 48
      union all select value from jsonb_array_elements(p_armor)
      union all select value from jsonb_array_elements(p_slots)
      union all select value->'stack' from jsonb_array_elements(p_drops)
    ) a where jsonb_typeof(v) = 'object' and v ? 'id' group by (v - 'count')::text
  ) sums;
  return result;
end $$;

-- 3. Harden mconline_profile: validate inv/armor stacks on every profile write.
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

-- 4. Fix blockcraft_drop_op: validate JSON types BEFORE casting ::numeric (prevents 22P02).
create or replace function public.blockcraft_drop_op(
  p_world text, p_actor text, p_op text, p_drop jsonb default null,
  p_uid text default null, p_dim text default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.blockcraft_drops%rowtype;
  expiry timestamptz;
  n numeric;
begin
  if p_world is null or length(p_world) not between 1 and 80 or
     p_actor is null or p_actor !~ '^p[0-9a-f]{19}$' then
    raise exception 'Invalid world or player identity';
  end if;
  if p_op = 'put' then
    if p_drop is null or jsonb_typeof(p_drop) is distinct from 'object' or octet_length(p_drop::text) > 8192 or
       p_drop->>'owner' is distinct from p_actor or p_drop ? 'claimedBy' or
       coalesce(p_drop->>'uid', '') !~ '^[a-zA-Z0-9_:-]{1,160}$' or
       coalesce(p_drop->>'d', '') not in ('o', 'n') or
       jsonb_typeof(p_drop->'created') is distinct from 'number' or
       jsonb_typeof(p_drop->'expires') is distinct from 'number' or
       jsonb_typeof(p_drop->'stack') is distinct from 'object' or
       jsonb_typeof(p_drop->'pos') is distinct from 'array' or
       jsonb_typeof(p_drop->'vel') is distinct from 'array' then
      raise exception 'Invalid drop';
    end if;
    if p_drop ? 'pickupAfter' and (jsonb_typeof(p_drop->'pickupAfter') is distinct from 'number' or
       (p_drop->>'pickupAfter')::numeric < (p_drop->>'created')::numeric or
       (p_drop->>'pickupAfter')::numeric > (p_drop->>'created')::numeric + 2000) then
      raise exception 'Invalid pickup delay';
    end if;
    if jsonb_array_length(p_drop->'pos') <> 3 or jsonb_array_length(p_drop->'vel') <> 3 then
      raise exception 'Invalid vectors';
    end if;
    for n in select case when jsonb_typeof(value) = 'number' then value::text::numeric else null end from jsonb_array_elements(p_drop->'pos') loop
      if n is null or abs(n) > 1000000 then raise exception 'Position out of range'; end if;
    end loop;
    for n in select case when jsonb_typeof(value) = 'number' then value::text::numeric else null end from jsonb_array_elements(p_drop->'vel') loop
      if n is null or abs(n) > 100 then raise exception 'Velocity out of range'; end if;
    end loop;
    if jsonb_typeof(p_drop->'stack'->'count') is distinct from 'number' then raise exception 'Invalid count'; end if;
    n := (p_drop->'stack'->>'count')::numeric;
    if n is null or n <> trunc(n) or n not between 1 and 64 then raise exception 'Invalid count'; end if;
    if jsonb_typeof(p_drop->'stack'->'id') is distinct from 'number' then raise exception 'Invalid item'; end if;
    n := (p_drop->'stack'->>'id')::numeric;
    if n is null or n <> trunc(n) or n not between 1 and 65535 then raise exception 'Invalid item'; end if;
    expiry := to_timestamp((p_drop->>'expires')::double precision / 1000);
    if expiry is null or expiry > now() + interval '5 minutes 10 seconds' or
       (p_drop->>'created')::numeric > extract(epoch from now()) * 1000 + 10000 or
       (p_drop->>'expires')::numeric - (p_drop->>'created')::numeric not between 1 and 300000 then
      raise exception 'Invalid lifetime';
    end if;
    delete from public.blockcraft_drops where expires_at < now() - interval '1 day' and (acknowledged or claimed_by is null);
    if expiry <= now() then return; end if;
    insert into public.blockcraft_drops(world, uid, owner, payload, expires_at)
      values(p_world, p_drop->>'uid', p_actor, p_drop, expiry) on conflict do nothing;
    return query select payload from public.blockcraft_drops where world = p_world and uid = p_drop->>'uid' and not acknowledged and claimed_by is null;
  elsif p_op = 'claim' then
    if p_dim is null or p_dim not in ('o', 'n') then return; end if;
    select * into r from public.blockcraft_drops where world = p_world and uid = p_uid for update;
    if not found or r.acknowledged or r.payload->>'d' <> p_dim or
       (r.claimed_by is null and r.expires_at <= now()) or
       (r.claimed_by is not null and r.claimed_by <> p_actor) then return; end if;
    if r.claimed_by is null and r.owner = p_actor and
       coalesce((r.payload->>'pickupAfter')::numeric, 0) > extract(epoch from clock_timestamp()) * 1000 then return; end if;
    update public.blockcraft_drops set claimed_by = p_actor where world = p_world and uid = p_uid;
    return next jsonb_set(r.payload, '{claimedBy}', to_jsonb(p_actor));
  elsif p_op = 'ack' then
    update public.blockcraft_drops set acknowledged = true where world = p_world and uid = p_uid and claimed_by = p_actor;
  elsif p_op = 'list' then
    return query select case when claimed_by is null then payload else jsonb_set(payload, '{claimedBy}', to_jsonb(claimed_by)) end
      from public.blockcraft_drops where world = p_world and not acknowledged and
      ((claimed_by is null and expires_at > now()) or claimed_by = p_actor)
      order by expires_at desc limit 2048;
  else raise exception 'Invalid operation';
  end if;
end; $$;

-- 5. Table growth bounds & missing indexes for chest operations and shared mobs.
alter table public.mconline_chest_operations add column if not exists created_at timestamptz not null default now();
create index if not exists mconline_chest_operations_world_created on public.mconline_chest_operations(world, created_at);
create index if not exists mconline_mob_hits_world_target on public.mconline_mob_hits(world, target);
create index if not exists mconline_mob_hits_created on public.mconline_mob_hits(created_at);
create index if not exists mconline_mob_regions_lease on public.mconline_mob_regions(world, lease_until);

-- 6. Harden mconline_chest:
--    - Validate seed & legacy stacks with mconline_validate_stacks.
--    - Verify modified blockcraft_blocks entries aren't non-chest blocks on open / dropBlock.
--    - Use strict RFC-4122 UUID regex for operation IDs.
--    - Lazily prune old tombstones (> 7 days) from mconline_chest_operations.
create or replace function public.mconline_chest(p_account uuid, p_username text, p_session text, p_world text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,extensions as $$
declare
  m jsonb;
  ref jsonb := p_args->'ref';
  c public.mconline_chests%rowtype;
  previous public.blockcraft_players%rowtype;
  existing_block integer;
  incoming jsonb;
  original jsonb;
  pending boolean := false;
  slot integer;
  target jsonb;
  item jsonb;
  ok boolean := false;
  operation text := p_args->>'id';
  p jsonb := p_args->'profile';
  saved jsonb;
  drops jsonb := coalesce(p_args->'drops', '[]');
  stamp numeric;
  block_result jsonb;
  extra jsonb := '[]';
begin
  m := public.mconline_member_v2(p_account, p_username, p_session, p_world, 'touch', null);
  if p_args->>'op' <> 'cancel' then perform public.mconline_container_access(p_world, m, ref); end if;
  if octet_length(p_args::text) > 131072 then raise exception 'Za duża transakcja.'; end if;
  select * into previous from public.blockcraft_players where world = p_world and pid = m->>'pid' for update;
  select * into c from public.mconline_chests where world = p_world and dim = ref->>'d' and x = (ref->>'x')::int and y = (ref->>'y')::int and z = (ref->>'z')::int for update;
  if p_args->>'op' = 'open' then
    if not found then
      select b.block into existing_block from public.blockcraft_blocks b
        where b.world = p_world and b.dim = ref->>'d' and b.x = (ref->>'x')::int and b.y = (ref->>'y')::int and b.z = (ref->>'z')::int;
      if found and existing_block not in (54, 74, 438, 439, 440, 441, 442, 443) then
        raise exception 'W tym miejscu nie ma skrzyni.';
      end if;
      incoming := coalesce(p_args->'seed', '[]');
      if jsonb_typeof(incoming) <> 'array' or jsonb_array_length(incoming) > 27 then raise exception 'Nieprawidłowa skrzynia.'; end if;
      perform public.mconline_validate_stacks(incoming, 27);
      while jsonb_array_length(incoming) < 27 loop incoming := incoming || '[null]'::jsonb; end loop;
      insert into public.mconline_chests(world, dim, x, y, z, slots) values(p_world, ref->>'d', (ref->>'x')::int, (ref->>'y')::int, (ref->>'z')::int, incoming) returning * into c;
    end if;
    if c.destroyed and exists(select 1 from public.blockcraft_blocks b where b.world = p_world and b.dim = c.dim and b.x = c.x and b.y = c.y and b.z = c.z and b.block in (54, 74, 438, 439, 440, 441, 442, 443)) then
      update public.mconline_chests set destroyed = false, slots = (select jsonb_agg(null::text) from generate_series(1, 27)), revision = revision + 1 where world = p_world and dim = c.dim and x = c.x and y = c.y and z = c.z returning * into c;
    end if;
    if p_args ? 'legacy' and jsonb_typeof(p_args->'legacy') = 'array' and jsonb_array_length(p_args->'legacy') <= 27 then
      perform public.mconline_validate_stacks(p_args->'legacy', 27);
      insert into public.mconline_chest_imports(world, pid, dim, x, y, z, original) values(p_world, m->>'pid', c.dim, c.x, c.y, c.z, p_args->'legacy') on conflict do nothing;
    end if;
    select i.original into original from public.mconline_chest_imports i where i.world = p_world and i.pid = m->>'pid' and i.dim = c.dim and i.x = c.x and i.y = c.y and i.z = c.z and not i.done for update;
    if found and not c.destroyed then
      incoming := c.slots; pending := false;
      for item in select value from jsonb_array_elements(original) where jsonb_typeof(value) = 'object' loop
        slot := null;
        select (n - 1)::int into slot from jsonb_array_elements(incoming) with ordinality a(value, n) where value = 'null'::jsonb order by n limit 1;
        if slot is null then pending := true; exit; end if;
        incoming := jsonb_set(incoming, array[slot::text], item);
      end loop;
      if not pending then
        update public.mconline_chests set slots = incoming, revision = revision + 1 where world = p_world and dim = c.dim and x = c.x and y = c.y and z = c.z returning * into c;
        update public.mconline_chest_imports set done = true where world = p_world and pid = m->>'pid' and dim = c.dim and x = c.x and y = c.y and z = c.z;
      end if;
    end if;
    return jsonb_build_object('d', c.dim, 'x', c.x, 'y', c.y, 'z', c.z, 'slots', c.slots, 'revision', c.revision, 'destroyed', c.destroyed, 'legacyPending', pending);
  end if;
  if operation is null or operation !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(p_args->>'op', '') not in ('commit', 'cancel') then
    raise exception 'Nieprawidłowa operacja.';
  end if;
  delete from public.mconline_chest_operations where world = p_world and created_at < now() - interval '7 days';
  select committed into ok from public.mconline_chest_operations where world = p_world and pid = m->>'pid' and mconline_chest_operations.operation = p_args->>'id';
  if not found then
    ok := p_args->>'op' = 'commit' and previous.updated_at is not distinct from (p->>'mconline_base')::timestamptz and c.revision = (p_args->>'revision')::bigint and not c.destroyed and c.world is not null;
    if ok then
      target := p_args->'slots';
      if jsonb_typeof(target) is distinct from 'array' or jsonb_array_length(target) <> 27 or jsonb_typeof(drops) is distinct from 'array' or jsonb_array_length(drops) > 100 then
        raise exception 'Nieprawidłowe sloty.';
      end if;
      if coalesce((p_args->>'dropBlock')::boolean, false) then
        if not coalesce((p_args->>'destroy')::boolean, false) or p_world = 'city' then raise exception 'Nieprawidłowy łup bloku.'; end if;
        select b.block into existing_block from public.blockcraft_blocks b
          where b.world = p_world and b.dim = c.dim and b.x = c.x and b.y = c.y and b.z = c.z;
        if found and existing_block not in (54, 74, 438, 439, 440, 441, 442, 443) then
          raise exception 'Nieprawidłowy łup bloku.';
        end if;
        extra := '[{"stack":{"id":54,"count":1}}]';
      end if;
      if public.mconline_item_totals(previous.inv::jsonb, previous.armor::jsonb, c.slots, extra) is distinct from public.mconline_item_totals((p->>'inv')::jsonb, (p->>'armor')::jsonb, target, drops) then
        raise exception 'Niezgodny bilans przedmiotów.';
      end if;
      if coalesce((p_args->>'destroy')::boolean, false) then
        if exists(select 1 from jsonb_array_elements(target) a where jsonb_typeof(a) = 'object') then raise exception 'Niszczenie nie opróżniło skrzyni.'; end if;
        incoming := jsonb_build_array(jsonb_build_object('x', c.x, 'y', c.y, 'z', c.z, 'id', 0, 'd', c.dim));
        if p_world = 'city' then block_result := public.blockcraft_city_write_blocks(p_world, m->>'capability', incoming);
        else block_result := public.blockcraft_write_blocks(p_world, m->>'capability', incoming); end if;
      end if;
      saved := public.mconline_profile(p_account, p_username, p_session, p_world, p, true, (p->>'mconline_base')::timestamptz, operation, false)->0;
      update public.mconline_chests set slots = target, revision = revision + 1, destroyed = coalesce((p_args->>'destroy')::boolean, false) where world = p_world and dim = c.dim and x = c.x and y = c.y and z = c.z returning * into c;
      stamp := extract(epoch from clock_timestamp()) * 1000;
      for item in select value from jsonb_array_elements(drops) loop
        item := item || jsonb_build_object('owner', m->>'pid', 'd', c.dim, 'created', stamp, 'expires', stamp + 300000);
        if item ? 'pickupAfter' then item := item || jsonb_build_object('pickupAfter', stamp + 2000); end if;
        perform public.blockcraft_drop_op(p_world, m->>'pid', 'put', item, null, null);
      end loop;
    end if;
    insert into public.mconline_chest_operations(world, pid, operation, committed, created_at)
      values(p_world, m->>'pid', operation, coalesce(ok, false), now());
  end if;
  select to_jsonb(a) into saved from public.blockcraft_players a where world = p_world and pid = m->>'pid';
  if p_args->>'op' = 'cancel' then c.slots := (select jsonb_agg(null::text) from generate_series(1, 27)); c.destroyed := true; end if;
  return jsonb_build_object('committed', coalesce(ok, false), 'profile', saved, 'chest', jsonb_build_object('d', c.dim, 'x', c.x, 'y', c.y, 'z', c.z, 'slots', c.slots, 'revision', c.revision, 'destroyed', c.destroyed));
end $$;

-- 7. Renew lease inside mconline_poll so gateway does not need a separate touch RPC + double advisory lock.
do $$
begin
  if to_regclass('public.mconline_members') is not null and to_regclass('public.mconline_messages') is not null then
    execute $fn$
      create or replace function public.mconline_poll(p_account uuid, p_session text, p_world text, p_presence jsonb, p_messages jsonb, p_since bigint default 0)
      returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $body$
      declare m public.mconline_members%rowtype; msgs jsonb; roster jsonb; head bigint; msg jsonb; at timestamptz;
      begin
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
          set lease_until = at + interval '60 seconds',
              presence = jsonb_build_object('id', m.pid, 'name', m.username, 'hue', p_presence->'hue', 'skin', left(p_presence->>'skin', 24))
          where account = p_account;
        delete from public.mconline_messages where created_at < at - interval '2 minutes';
        for msg in select value from jsonb_array_elements(p_messages) loop
          if msg->>'t' not in ('pos', 'edits', 'drops', 'pvp', 'chat', 'tpa', 'bye') or msg->>'t' is null then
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
        return jsonb_build_object('messages', msgs, 'cursor', head, 'presence', roster);
      end $body$;
    $fn$;
    revoke all on function public.mconline_poll(uuid, text, text, jsonb, jsonb, bigint) from public, anon, authenticated;
    grant execute on function public.mconline_poll(uuid, text, text, jsonb, jsonb, bigint) to service_role;
  end if;
end $$;

-- 8. Prune abandoned empty mob regions whose leases expired over 24 hours ago.
create or replace function public.mconline_prune_mob_regions(p_world text) returns void
language sql security definer set search_path=pg_catalog,public as $$
  delete from public.mconline_mob_regions
  where world = p_world and lease_until is not null and lease_until < now() - interval '24 hours'
    and mobs = '[]'::jsonb;
$$;

-- 9. Add lightweight metadata-only world list ('list_meta') and single-world fetch ('get')
--    to mconline_worlds_op while keeping 'list' 100% backward compatible.
do $$
begin
  if to_regclass('public.mconline_worlds') is not null then
    execute $fn$
      create or replace function public.mconline_worlds_op(p_token text, p_op text, p_id text default null, p_expected bigint default 0, p_data jsonb default null)
      returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $body$
      declare uid uuid; current_revision bigint; next_revision bigint; result jsonb; identity jsonb;
      begin
        identity := public.mconline_identity(p_token); uid := (identity->>'id')::uuid;
        perform pg_advisory_xact_lock(hashtextextended('mconline-worlds:' || uid::text, 0));
        if p_op = 'list' then
          select coalesce(jsonb_agg(jsonb_build_object('id', id, 'revision', revision, 'data', data) order by updated_at desc), '[]')
            into result from public.mconline_worlds where owner = uid;
          return jsonb_build_object('identity', identity, 'worlds', result, 'epoch', '2026-11-05');
        end if;
        if p_op = 'list_meta' then
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', id, 'revision', revision, 'updated_at', updated_at,
            'name', data->>'name', 'mode', data->>'mode', 'worldType', data->>'worldType', 'seed', data->'seed'
          ) order by updated_at desc), '[]') into result from public.mconline_worlds where owner = uid;
          return jsonb_build_object('identity', identity, 'worlds', result, 'epoch', '2026-11-05');
        end if;
        if p_id is null or length(p_id) not between 1 and 120 or p_id !~ ('^a' || uid::text || '_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
          raise exception 'Nieprawidłowy identyfikator świata.';
        end if;
        if p_op = 'get' then
          select jsonb_build_object('id', id, 'revision', revision, 'data', data) into result
            from public.mconline_worlds where owner = uid and id = p_id;
          return jsonb_build_object('identity', identity, 'world', result);
        end if;
        select revision into current_revision from public.mconline_worlds where owner = uid and id = p_id for update;
        if coalesce(current_revision, 0) is distinct from p_expected then
          raise exception 'Konflikt wersji: świat zmieniono na innym urządzeniu.' using errcode = '40001';
        end if;
        if p_op = 'delete' then
          delete from public.mconline_worlds where owner = uid and id = p_id;
          return jsonb_build_object('revision', 0);
        elsif p_op = 'put' then
          if p_data is null or jsonb_typeof(p_data) <> 'object' or p_data->>'id' is distinct from p_id or jsonb_typeof(p_data->'seed') is distinct from 'number' or octet_length(p_data::text) > 8388608 then
            raise exception 'Nieprawidłowy lub zbyt duży zapis (limit 8 MiB).';
          end if;
          if current_revision is null and (select count(*) from public.mconline_worlds where owner = uid) >= 8 then
            raise exception 'Limit 8 światów na koncie.';
          end if;
          if (select coalesce(sum(octet_length(data::text)), 0) from public.mconline_worlds where owner = uid and id <> p_id) + octet_length(p_data::text) > 33554432 then
            raise exception 'Limit 32 MiB zapisów na koncie.';
          end if;
          next_revision := nextval('public.mconline_world_versions');
          insert into public.mconline_worlds(owner, id, revision, data) values(uid, p_id, next_revision, p_data)
            on conflict(owner, id) do update set revision = excluded.revision, data = excluded.data, updated_at = clock_timestamp();
          return jsonb_build_object('revision', next_revision);
        else raise exception 'Nieznana operacja świata.';
        end if;
      end $body$;
    $fn$;
    revoke all on function public.mconline_worlds_op(text, text, text, bigint, jsonb) from public;
    grant execute on function public.mconline_worlds_op(text, text, text, bigint, jsonb) to anon, authenticated;
  end if;
end $$;

-- Lock down helper privileges explicitly.
revoke all on function
  public.mconline_validate_stacks(jsonb, integer),
  public.mconline_item_totals(jsonb, jsonb, jsonb, jsonb),
  public.mconline_profile(uuid, text, text, text, jsonb, boolean, timestamptz, text, boolean),
  public.blockcraft_drop_op(text, text, text, jsonb, text, text),
  public.mconline_chest(uuid, text, text, text, jsonb),
  public.mconline_prune_mob_regions(text)
from public, anon, authenticated;

grant execute on function
  public.mconline_profile(uuid, text, text, text, jsonb, boolean, timestamptz, text, boolean),
  public.blockcraft_drop_op(text, text, text, jsonb, text, text),
  public.mconline_chest(uuid, text, text, text, jsonb),
  public.mconline_prune_mob_regions(text)
to service_role;
