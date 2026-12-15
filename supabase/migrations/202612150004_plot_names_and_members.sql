-- Additive plot metadata & member permissions migration.
-- Adds:
--   1. Custom plot titles (`title`, up to 32 chars) while keeping `name` as owner username.
--   2. Trusted plot members (`members jsonb`: [{ hash, name }], max 16 per plot).
--   3. `updated_at` timestamp wired into `mconline_poll.plot_rev` for instant live sync.
--   4. `rename`, `trust`, `untrust` operations on `blockcraft_plot` and `blockcraft_city_plot`
--      resolving target capabilities strictly server-side from `mconline_members`.
--   5. Member-aware authorization in `blockcraft_write_blocks`, `blockcraft_city_write_blocks`,
--      and `mconline_container_access`.
-- Safe and idempotent on both fresh and existing deployments.

alter table public.blockcraft_blocks
  add column if not exists builder text;

create sequence if not exists public.blockcraft_block_versions;

alter table public.blockcraft_blocks
  add column if not exists version bigint not null default nextval('public.blockcraft_block_versions');

alter table public.blockcraft_blocks
  add column if not exists updated_at timestamptz not null default now();

alter table public.blockcraft_plots
  add column if not exists name text not null default 'Gracz';

alter table public.blockcraft_plots
  add column if not exists title text not null default '' check (length(title) <= 32);

alter table public.blockcraft_plots
  add column if not exists members jsonb not null default '[]'::jsonb;

alter table public.blockcraft_plots
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.mconline_plot_can_edit(
  p_owner text,
  p_members jsonb,
  p_actor text
) returns boolean
language sql
immutable
set search_path = pg_catalog, public
as $$
  select p_owner is not null and (
    p_owner = p_actor
    or (
      p_members is not null
      and jsonb_typeof(p_members) = 'array'
      and exists (
        select 1
        from jsonb_array_elements(p_members) as m
        where m->>'hash' = p_actor
      )
    )
  );
$$;

create or replace function public.mconline_resolve_member_plot_hash(
  p_username text
) returns table(member_hash text, canonical_name text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  clean text;
begin
  clean := left(trim(regexp_replace(coalesce(p_username, ''), '[\x00-\x1f\x7f]', '', 'g')), 20);
  if clean = '' then
    raise exception 'Podaj nick gracza.';
  end if;
  if to_regclass('public.mconline_members') is null then
    raise exception 'Lista kont graczy jest niedostępna.';
  end if;
  return query execute
    'select encode(sha256(convert_to(capability, ''UTF8'')), ''hex''), username
       from public.mconline_members
      where lower(username) = lower($1)
      order by lease_until desc nulls last, account
      limit 1'
    using clean;
end $$;

drop function if exists public.blockcraft_plot(text, text, text, integer, integer, text);
create or replace function public.blockcraft_plot(
  p_world text,
  p_key text,
  p_op text,
  p_cx integer default 0,
  p_cz integer default 0,
  p_name text default 'Gracz',
  p_arg text default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  actor text;
  existing_owner text;
  existing_members jsonb;
  clean_title text;
  target_hash text;
  target_name text;
  filtered jsonb;
  rows jsonb;
begin
  if p_world is distinct from 'public' or p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Nieprawidłowy klucz działek.';
  end if;
  actor := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');

  if p_op is distinct from 'list' then
    if p_cx is null or p_cz is null or abs(p_cx::bigint) > 1999999 or abs(p_cz::bigint) > 1999999 then
      raise exception 'Działka poza granicami świata.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('blockcraft-plots:' || p_world, 0));
    select owner, members into existing_owner, existing_members
      from public.blockcraft_plots
     where world = p_world and cx = p_cx and cz = p_cz;

    if p_op = 'claim' then
      if existing_owner is not null then
        raise exception 'Działka jest już zajęta.';
      end if;
      if (select count(*) from public.blockcraft_plots where world = p_world and owner = actor) >= 4 then
        raise exception 'Limit czterech działek.';
      end if;
      if exists (
        select 1 from public.blockcraft_blocks
         where world = p_world and dim = 'o'
           and x between p_cx * 16 and p_cx * 16 + 15
           and z between p_cz * 16 and p_cz * 16 + 15
           and builder is distinct from actor
      ) then
        raise exception 'Teren zawiera cudze lub starsze budowle. Wybierz wolne miejsce.';
      end if;
      clean_title := left(trim(regexp_replace(coalesce(p_arg, ''), '[\x00-\x1f\x7f]', ' ', 'g')), 32);
      insert into public.blockcraft_plots(world, cx, cz, owner, name, title, members, updated_at)
      values (p_world, p_cx, p_cz, actor, left(coalesce(p_name, 'Gracz'), 20), clean_title, '[]'::jsonb, now());

    elsif p_op = 'release' then
      if existing_owner is distinct from actor then
        raise exception 'To nie jest twoja działka.';
      end if;
      delete from public.blockcraft_plots where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'rename' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może zmienić nazwę działki.';
      end if;
      clean_title := left(trim(regexp_replace(coalesce(p_arg, ''), '[\x00-\x1f\x7f]', ' ', 'g')), 32);
      update public.blockcraft_plots
         set title = clean_title,
             name = left(coalesce(p_name, name), 20),
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'trust' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może nadawać uprawnienia na działce.';
      end if;
      select r.member_hash, r.canonical_name into target_hash, target_name
        from public.mconline_resolve_member_plot_hash(p_arg) as r;
      if target_hash is null then
        raise exception 'Nie znaleziono gracza „%”. Gracz musi przynajmniej raz wejść na serwer.', left(trim(coalesce(p_arg, '')), 20);
      end if;
      if target_hash = actor then
        raise exception 'Jesteś już właścicielem tej działki.';
      end if;
      select coalesce(jsonb_agg(m), '[]'::jsonb) into filtered
        from jsonb_array_elements(coalesce(existing_members, '[]'::jsonb)) as m
       where m->>'hash' <> target_hash;
      if jsonb_array_length(filtered) >= 16 then
        raise exception 'Limit 16 uprawnionych graczy na jednej działce.';
      end if;
      update public.blockcraft_plots
         set members = filtered || jsonb_build_array(jsonb_build_object('hash', target_hash, 'name', left(target_name, 20))),
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'untrust' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może usuwać uprawnienia na działce.';
      end if;
      clean_title := left(trim(coalesce(p_arg, '')), 64);
      if clean_title = '' then
        raise exception 'Podaj nick gracza do usunięcia.';
      end if;
      select coalesce(jsonb_agg(m), '[]'::jsonb) into filtered
        from jsonb_array_elements(coalesce(existing_members, '[]'::jsonb)) as m
       where lower(coalesce(m->>'name', '')) <> lower(clean_title)
         and coalesce(m->>'hash', '') <> clean_title;
      if jsonb_array_length(filtered) = jsonb_array_length(coalesce(existing_members, '[]'::jsonb)) then
        raise exception 'Gracz „%” nie ma uprawnień na tej działce.', left(clean_title, 20);
      end if;
      update public.blockcraft_plots
         set members = filtered,
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    else
      raise exception 'Nieznana operacja działki.';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'cx', cx,
        'cz', cz,
        'owner', owner,
        'name', name,
        'title', coalesce(title, ''),
        'members', coalesce(members, '[]'::jsonb)
      )
    ),
    '[]'::jsonb
  ) into rows
  from public.blockcraft_plots
  where world = p_world;

  return jsonb_build_object('owner', actor, 'plots', rows);
end $$;

drop function if exists public.blockcraft_city_plot(text, text, text, integer, integer, text);
create or replace function public.blockcraft_city_plot(
  p_world text,
  p_key text,
  p_op text,
  p_cx integer default 0,
  p_cz integer default 0,
  p_name text default 'Gracz',
  p_arg text default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  actor text;
  existing_owner text;
  existing_members jsonb;
  clean_title text;
  target_hash text;
  target_name text;
  filtered jsonb;
  rows jsonb;
begin
  if p_world is distinct from 'city' or p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Nieprawidłowy klucz działek.';
  end if;
  actor := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');

  if p_op is distinct from 'list' then
    if p_cx is null or p_cz is null or p_cx not between -16 and 15 or p_cz not between -16 and 15 then
      raise exception 'Działka poza granicami świata.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('blockcraft-plots:' || p_world, 0));
    select owner, members into existing_owner, existing_members
      from public.blockcraft_plots
     where world = p_world and cx = p_cx and cz = p_cz;

    if p_op = 'claim' then
      if existing_owner is not null then
        raise exception 'Działka jest już zajęta.';
      end if;
      if (select count(*) from public.blockcraft_plots where world = p_world and owner = actor) >= 4 then
        raise exception 'Limit czterech działek.';
      end if;
      clean_title := left(trim(regexp_replace(coalesce(p_arg, ''), '[\x00-\x1f\x7f]', ' ', 'g')), 32);
      insert into public.blockcraft_plots(world, cx, cz, owner, name, title, members, updated_at)
      values (p_world, p_cx, p_cz, actor, left(coalesce(p_name, 'Gracz'), 20), clean_title, '[]'::jsonb, now());

    elsif p_op = 'release' then
      if existing_owner is distinct from actor then
        raise exception 'To nie jest twoja działka.';
      end if;
      delete from public.blockcraft_plots where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'rename' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może zmienić nazwę działki.';
      end if;
      clean_title := left(trim(regexp_replace(coalesce(p_arg, ''), '[\x00-\x1f\x7f]', ' ', 'g')), 32);
      update public.blockcraft_plots
         set title = clean_title,
             name = left(coalesce(p_name, name), 20),
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'trust' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może nadawać uprawnienia na działce.';
      end if;
      select r.member_hash, r.canonical_name into target_hash, target_name
        from public.mconline_resolve_member_plot_hash(p_arg) as r;
      if target_hash is null then
        raise exception 'Nie znaleziono gracza „%”. Gracz musi przynajmniej raz wejść na serwer.', left(trim(coalesce(p_arg, '')), 20);
      end if;
      if target_hash = actor then
        raise exception 'Jesteś już właścicielem tej działki.';
      end if;
      select coalesce(jsonb_agg(m), '[]'::jsonb) into filtered
        from jsonb_array_elements(coalesce(existing_members, '[]'::jsonb)) as m
       where m->>'hash' <> target_hash;
      if jsonb_array_length(filtered) >= 16 then
        raise exception 'Limit 16 uprawnionych graczy na jednej działce.';
      end if;
      update public.blockcraft_plots
         set members = filtered || jsonb_build_array(jsonb_build_object('hash', target_hash, 'name', left(target_name, 20))),
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    elsif p_op = 'untrust' then
      if existing_owner is distinct from actor then
        raise exception 'Tylko właściciel może usuwać uprawnienia na działce.';
      end if;
      clean_title := left(trim(coalesce(p_arg, '')), 64);
      if clean_title = '' then
        raise exception 'Podaj nick gracza do usunięcia.';
      end if;
      select coalesce(jsonb_agg(m), '[]'::jsonb) into filtered
        from jsonb_array_elements(coalesce(existing_members, '[]'::jsonb)) as m
       where lower(coalesce(m->>'name', '')) <> lower(clean_title)
         and coalesce(m->>'hash', '') <> clean_title;
      if jsonb_array_length(filtered) = jsonb_array_length(coalesce(existing_members, '[]'::jsonb)) then
        raise exception 'Gracz „%” nie ma uprawnień na tej działce.', left(clean_title, 20);
      end if;
      update public.blockcraft_plots
         set members = filtered,
             updated_at = now()
       where world = p_world and cx = p_cx and cz = p_cz;

    else
      raise exception 'Nieznana operacja działki.';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'cx', cx,
        'cz', cz,
        'owner', owner,
        'name', name,
        'title', coalesce(title, ''),
        'members', coalesce(members, '[]'::jsonb)
      )
    ),
    '[]'::jsonb
  ) into rows
  from public.blockcraft_plots
  where world = p_world;

  return jsonb_build_object('owner', actor, 'plots', rows);
end $$;

-- Update block writers (preserving 0..573 block bound) to authorize trusted plot members.
create or replace function public.blockcraft_write_blocks(p_world text, p_key text, p_edits jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  actor text;
  e record;
  owner_hash text;
  plot_members jsonb;
  old_id integer;
  rev bigint;
  accepted jsonb := '[]';
  rejected jsonb := '[]';
begin
  if p_world is distinct from 'public' or p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Nieprawidłowy klucz działek.';
  end if;
  if p_edits is null or jsonb_typeof(p_edits) <> 'array' or jsonb_array_length(p_edits) > 300 then
    raise exception 'Nieprawidłowa paczka bloków.';
  end if;
  actor := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('blockcraft-plots:' || p_world, 0));
  for e in select * from jsonb_to_recordset(p_edits) as r(x integer, y integer, z integer, id integer, d text) loop
    if e.x is null or e.y is null or e.z is null or e.id is null or e.d is null
       or e.d not in ('o', 'n') or e.y not between 0 and 255
       or abs(e.x::bigint) > 31999999 or abs(e.z::bigint) > 31999999
       or e.id not between 0 and 573 then
      raise exception 'Nieprawidłowy blok.';
    end if;
    owner_hash := null;
    plot_members := null;
    if e.d = 'o' then
      select owner, members into owner_hash, plot_members
        from public.blockcraft_plots
       where world = p_world
         and cx = floor(e.x / 16.0)::integer
         and cz = floor(e.z / 16.0)::integer;
    end if;
    if owner_hash is not null and not public.mconline_plot_can_edit(owner_hash, plot_members, actor) then
      old_id := null;
      select block into old_id from public.blockcraft_blocks where world = p_world and dim = e.d and x = e.x and y = e.y and z = e.z;
      rejected := rejected || jsonb_build_array(jsonb_build_object('x', e.x, 'y', e.y, 'z', e.z, 'id', old_id, 'd', e.d));
    else
      rev := nextval('public.blockcraft_block_versions');
      insert into public.blockcraft_blocks(world, dim, x, y, z, block, builder, version, updated_at)
      values (p_world, e.d, e.x, e.y, e.z, e.id, actor, rev, clock_timestamp())
      on conflict(world, dim, x, y, z)
      do update set block = excluded.block, builder = excluded.builder, version = excluded.version, updated_at = excluded.updated_at;
      accepted := accepted || jsonb_build_array(jsonb_build_object('x', e.x, 'y', e.y, 'z', e.z, 'id', e.id, 'd', e.d, 'version', rev));
    end if;
  end loop;
  return jsonb_build_object('accepted', accepted, 'rejected', rejected);
end $$;

create or replace function public.blockcraft_city_write_blocks(p_world text, p_key text, p_edits jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  actor text;
  e record;
  owner_hash text;
  plot_members jsonb;
  old_id integer;
  rev bigint;
  accepted jsonb := '[]';
  rejected jsonb := '[]';
begin
  if p_world is distinct from 'city' or p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Nieprawidłowy klucz działek.';
  end if;
  if p_edits is null or jsonb_typeof(p_edits) <> 'array' or jsonb_array_length(p_edits) > 300 then
    raise exception 'Nieprawidłowa paczka bloków.';
  end if;
  actor := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('blockcraft-plots:' || p_world, 0));
  for e in select * from jsonb_to_recordset(p_edits) as r(x integer, y integer, z integer, id integer, d text) loop
    if e.x is null or e.y is null or e.z is null or e.id is null or e.d is null
       or e.d not in ('o', 'n') or e.y not between 0 and 255
       or abs(e.x::bigint) > 31999999 or abs(e.z::bigint) > 31999999
       or e.id not between 0 and 573 then
      raise exception 'Nieprawidłowy blok.';
    end if;
    owner_hash := null;
    plot_members := null;
    if e.d = 'o' then
      select owner, members into owner_hash, plot_members
        from public.blockcraft_plots
       where world = p_world
         and cx = floor(e.x / 48.0)::integer
         and cz = floor(e.z / 48.0)::integer;
    end if;
    if e.d <> 'o' or e.y not between 1 and 127
       or floor(e.x / 48.0) not between -16 and 15
       or floor(e.z / 48.0) not between -16 and 15
       or ((e.x % 48) + 48) % 48 < 16
       or ((e.z % 48) + 48) % 48 < 16
       or not public.mconline_plot_can_edit(owner_hash, plot_members, actor) then
      old_id := null;
      select block into old_id from public.blockcraft_blocks where world = p_world and dim = e.d and x = e.x and y = e.y and z = e.z;
      rejected := rejected || jsonb_build_array(jsonb_build_object('x', e.x, 'y', e.y, 'z', e.z, 'id', old_id, 'd', e.d));
    else
      rev := nextval('public.blockcraft_block_versions');
      insert into public.blockcraft_blocks(world, dim, x, y, z, block, builder, version, updated_at)
      values (p_world, e.d, e.x, e.y, e.z, e.id, actor, rev, clock_timestamp())
      on conflict(world, dim, x, y, z)
      do update set block = excluded.block, builder = excluded.builder, version = excluded.version, updated_at = excluded.updated_at;
      accepted := accepted || jsonb_build_array(jsonb_build_object('x', e.x, 'y', e.y, 'z', e.z, 'id', e.id, 'd', e.d, 'version', rev));
    end if;
  end loop;
  return jsonb_build_object('accepted', accepted, 'rejected', rejected);
end $$;

-- Authorize trusted plot members on shared chests too.
do $$
begin
  if to_regprocedure('public.mconline_container_access(text,jsonb,jsonb)') is not null then
    execute $fn$
      create or replace function public.mconline_container_access(p_world text, p_member jsonb, p_ref jsonb)
      returns void
      language plpgsql
      security definer
      set search_path = pg_catalog, public
      as $body$
      declare
        x integer := (p_ref->>'x')::integer;
        y integer := (p_ref->>'y')::integer;
        z integer := (p_ref->>'z')::integer;
        owner_hash text;
        plot_members jsonb;
        actor text;
      begin
        if x is null or z is null or y is null
           or abs(x::bigint) > 1000000 or abs(z::bigint) > 1000000
           or y not between 0 and 255
           or coalesce(p_ref->>'d', '') not in ('o', 'n') then
          raise exception 'Nieprawidłowa pozycja skrzyni.';
        end if;
        perform pg_advisory_xact_lock(hashtextextended('blockcraft-plots:' || p_world, 0));
        actor := encode(sha256(convert_to(p_member->>'capability', 'UTF8')), 'hex');
        select owner, members into owner_hash, plot_members
          from public.blockcraft_plots
         where world = p_world
           and cx = floor(x / (case when p_world = 'city' then 48.0 else 16.0 end))::integer
           and cz = floor(z / (case when p_world = 'city' then 48.0 else 16.0 end))::integer;
        if p_world = 'city' then
          if p_ref->>'d' <> 'o' or y not between 1 and 127
             or floor(x / 48.0) not between -16 and 15
             or floor(z / 48.0) not between -16 and 15
             or ((x % 48) + 48) % 48 < 16
             or ((z % 48) + 48) % 48 < 16
             or not public.mconline_plot_can_edit(owner_hash, plot_members, actor) then
            raise exception 'Chroniona działka lub ulica.';
          end if;
        elsif p_ref->>'d' = 'o' and owner_hash is not null and not public.mconline_plot_can_edit(owner_hash, plot_members, actor) then
          raise exception 'To nie twoja działka.';
        end if;
      end $body$;
    $fn$;
  end if;
end $$;

-- Include `max(updated_at)` in `mconline_poll.plot_rev` so renames/trust/untrust propagate live.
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
    revoke all on function public.mconline_poll(uuid, text, text, jsonb, jsonb, bigint) from public, anon, authenticated;
    grant execute on function public.mconline_poll(uuid, text, text, jsonb, jsonb, bigint) to service_role;
  end if;
end $$;

-- Lock down all plot/member helper functions to service_role (gateway-only).
revoke all on function public.mconline_plot_can_edit(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.mconline_resolve_member_plot_hash(text) from public, anon, authenticated;
revoke all on function public.blockcraft_plot(text, text, text, integer, integer, text, text) from public, anon, authenticated;
revoke all on function public.blockcraft_city_plot(text, text, text, integer, integer, text, text) from public, anon, authenticated;
revoke all on function public.blockcraft_write_blocks(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.blockcraft_city_write_blocks(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.mconline_plot_can_edit(text, jsonb, text) to service_role;
grant execute on function public.mconline_resolve_member_plot_hash(text) to service_role;
grant execute on function public.blockcraft_plot(text, text, text, integer, integer, text, text) to service_role;
grant execute on function public.blockcraft_city_plot(text, text, text, integer, integer, text, text) to service_role;
grant execute on function public.blockcraft_write_blocks(text, text, jsonb) to service_role;
grant execute on function public.blockcraft_city_write_blocks(text, text, jsonb) to service_role;
