-- 2026-12-17: Multiplayer responsiveness & ghost-session fixes.
-- 1) mconline_member_v2 no longer takes the world-global 'mconline-inbox'
--    advisory lock. Every account read/profile/mobs/chest touch serialized on
--    ONE key per world, so a single profile save (~180 ms mean) stalled every
--    poll (~150 ms cadence) behind it: positions froze ("cały serwer zacina"),
--    queued tpa/pvp packets piled up behind the lock, and lease renewals raced
--    the clock (expired lease -> session death -> spurious disconnect/rejoin).
--    The per-account row lock (SELECT ... FOR UPDATE) already fences
--    join/touch/leave against concurrent polls of the SAME account, and
--    mconline_poll remains the only writer/reader of mconline_messages, so it
--    keeps the inbox lock to preserve message-cursor commit ordering.
-- 2) Lease renewals go from 60 s to 120 s: a background tab throttled to one
--    poll per minute can never observe its own lease as expired.
-- 3) join/replace no longer blanks presence. Resetting it opened a roster gap
--    right after a reconnect, so peers dropped and re-added the player —
--    a duplicate avatar reappeared elsewhere ("mój klon") together with a
--    spurious "dołączył do gry" message while the player never left.
-- Unchanged: P0409 live-session fence, resume proof, wrong world/session
-- errors, and the expired-lease guard (an expired lease still rejects
-- touch/poll and lifts the join fence for recovery).
do $$
begin
  if to_regclass('public.mconline_members') is not null then
    execute $fn$
      create or replace function public.mconline_member_v2(p_account uuid,p_username text,p_session text,p_world text,p_op text,p_resume text default null)
      returns jsonb language plpgsql security definer set search_path=pg_catalog,public,extensions as $body$
      declare m public.mconline_members%rowtype; proof text; at timestamptz;
      begin
       if p_account is null or p_session is null or p_session !~ '^[a-f0-9-]{36}$' or p_world is null or p_world not in ('public','city') or p_op is null or p_op not in ('join','replace','touch','leave') then raise exception 'Nieprawidłowa sesja gry.'; end if;
       if p_resume is not null then
         if p_resume !~ '^[a-f0-9]{64}$' then raise exception 'Nieprawidłowy identyfikator powrotu.'; end if;
         proof:=encode(sha256(convert_to(p_resume,'UTF8')),'hex');
       end if;
       if p_op in ('join','replace') then
         insert into public.mconline_members(account,pid,capability,username)
         values(p_account,'p'||left(encode(sha256(convert_to(p_account::text,'UTF8')),'hex'),19),encode(extensions.gen_random_bytes(32),'hex'),left(p_username,20)) on conflict do nothing;
       end if;
       select * into m from public.mconline_members where account=p_account for update;
       at:=clock_timestamp(); -- Renew from lock acquisition, not an old transaction start.
       if not found then raise exception 'Sesja gry wygasła. Połącz się ponownie.'; end if;
       if p_op in ('join','replace') then
         -- Only the SAME live tab's secret can resume automatically. Every join has
         -- a new session generation, so delayed old leave/touch cannot affect it.
         if p_op='join' and m.lease_until>at and m.session is distinct from p_session and (proof is null or m.resume_hash is distinct from proof) then
           raise exception 'Serwer pamięta wcześniejsze połączenie konta.' using errcode='P0409';
         end if;
       elsif m.session is distinct from p_session or m.world is distinct from p_world or m.lease_until is null or m.lease_until<=at then
         raise exception 'Sesja gry wygasła. Połącz się ponownie.';
       end if;
       if p_op='leave' then
         update public.mconline_members set session=null,lease_until=null,presence='{}' where account=p_account;
       else
         -- Presence is intentionally NOT reset on join/replace: the roster must
         -- not flicker during a same-account takeover; the next poll rewrites it.
         update public.mconline_members set session=p_session,world=p_world,username=left(p_username,20),lease_until=at+interval '120 seconds',
           resume_hash=case when p_op in ('join','replace') then proof else resume_hash end
         where account=p_account;
       end if;
       return jsonb_build_object('pid',m.pid,'capability',m.capability,'username',left(p_username,20),'cursor',(select coalesce(max(id),0) from public.mconline_messages where world=p_world));
      end $body$;
    $fn$;
    revoke all on function public.mconline_member_v2(uuid,text,text,text,text,text) from public,anon,authenticated;
    grant execute on function public.mconline_member_v2(uuid,text,text,text,text,text) to service_role;
  end if;
end $$;

-- mconline_poll: same body as 202612150004 (revision cursors included), only
-- the lease renewal window widens to 120 s. The inbox advisory lock stays here
-- on purpose: it serializes message insert+read per world so a committed
-- cursor can never skip a not-yet-committed packet (tpa/chat/pvp).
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
          set lease_until = at + interval '120 seconds',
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
