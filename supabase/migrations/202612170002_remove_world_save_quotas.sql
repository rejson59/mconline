-- 2026-12-17: Remove account world save quotas (8 worlds / 8 MiB per world /
-- 32 MiB per account). The caps rejected legitimate saves while the client
-- could only show a generic "sieć, sesja lub limit" error, so a real limit
-- looked like a network failure. Shape validation (object, id == p_id, numeric
-- seed), auth, advisory lock, optimistic concurrency and the table's remaining
-- constraints stay exactly as they were.

-- Drop the per-row size CHECK; its generated name is unknown, so look it up.
do $$
declare v_conname text;
begin
  if to_regclass('public.mconline_worlds') is null then return; end if;
  select c.conname into v_conname from pg_constraint c
   where c.conrelid = 'public.mconline_worlds'::regclass
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%octet_length%';
  if v_conname is not null then
    execute format('alter table public.mconline_worlds drop constraint %I', v_conname);
  end if;
end $$;

-- Same RPC as 202612150001 without the three quota checks.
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
          if p_data is null or jsonb_typeof(p_data) <> 'object' or p_data->>'id' is distinct from p_id or jsonb_typeof(p_data->'seed') is distinct from 'number' then
            raise exception 'Nieprawidłowy zapis świata.';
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
