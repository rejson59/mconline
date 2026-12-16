-- 2026-12-15: Multiplayer responsiveness upgrade.
-- Piggyback lightweight world revision cursors (block_rev, plot_rev, drop_rev) on
-- mconline_poll so connected clients react to block/plot/drop updates on the very
-- next poll (~150 ms) and avoid blind redundant polling when nothing changed.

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
        -- Indexed O(log N) revision probes piggybacked onto every poll reply.
        if to_regclass('public.blockcraft_blocks') is not null then
          select coalesce(max(version), 0) into block_rev from public.blockcraft_blocks where world = p_world;
        end if;
        if to_regclass('public.blockcraft_plots') is not null then
          select count(*)::text || ':' || coalesce(max(cx)::text, '0') || ':' || coalesce(max(cz)::text, '0')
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
