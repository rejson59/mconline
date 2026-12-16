-- Additive migration 4.51:
-- 1) Expand block writer bounds to 0..599 (HOPPER..JUKEBOX: 587..599)
--    preserving deployed capability/plot checks, locks, CAS/version handling and ACLs verbatim.
-- 2) Add cloud-synced per-account Ender Chest storage (`blockcraft_ender_chests`) and fenced RPC.

do $$
declare signature text; definition text;
  bound_586 constant text := 'e.id not between 0 and 586';
  bound_584 constant text := 'e.id not between 0 and 584';
  bound_573 constant text := 'e.id not between 0 and 573';
  bound_518 constant text := 'e.id not between 0 and 518';
  bound_511 constant text := 'e.id not between 0 and 511';
  new_bound constant text := 'e.id not between 0 and 599';
begin
  foreach signature in array array[
    'public.blockcraft_write_blocks(text,text,jsonb)',
    'public.blockcraft_city_write_blocks(text,text,jsonb)'
  ] loop
    if to_regprocedure(signature) is null then continue; end if;
    definition := pg_get_functiondef(signature::regprocedure);
    if array_length(string_to_array(definition, bound_586), 1) = 2 then
      execute replace(definition, bound_586, new_bound);
    elsif array_length(string_to_array(definition, bound_584), 1) = 2 then
      execute replace(definition, bound_584, new_bound);
    elsif array_length(string_to_array(definition, bound_573), 1) = 2 then
      execute replace(definition, bound_573, new_bound);
    elsif array_length(string_to_array(definition, bound_518), 1) = 2 then
      execute replace(definition, bound_518, new_bound);
    elsif array_length(string_to_array(definition, bound_511), 1) = 2 then
      execute replace(definition, bound_511, new_bound);
    elsif array_length(string_to_array(definition, new_bound), 1) <> 2 then
      raise exception 'Unexpected block writer validation: %; refusing to replace function.', signature;
    end if;
  end loop;
end $$;

create table if not exists public.blockcraft_ender_chests (
  account_id uuid primary key,
  slots jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.blockcraft_ender_chests enable row level security;

create or replace function public.mconline_ender_chest(
  p_account uuid,
  p_op text,
  p_slots jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  stored jsonb;
begin
  if p_account is null then
    raise exception 'Brak konta.';
  end if;
  if p_op = 'get' then
    select slots into stored from public.blockcraft_ender_chests where account_id = p_account;
    return jsonb_build_object('ok', true, 'slots', coalesce(stored, '[]'::jsonb));
  elsif p_op = 'set' then
    if p_slots is null or jsonb_typeof(p_slots) <> 'array' then
      raise exception 'Nieprawidłowa zawartość Skrzyni Kresu.';
    end if;
    if jsonb_array_length(p_slots) > 27 then
      raise exception 'Za dużo slotów Skrzyni Kresu.';
    end if;
    insert into public.blockcraft_ender_chests (account_id, slots, updated_at)
    values (p_account, p_slots, now())
    on conflict (account_id)
    do update set slots = excluded.slots, updated_at = now();
    return jsonb_build_object('ok', true, 'slots', p_slots);
  else
    raise exception 'Nieznana operacja Skrzyni Kresu.';
  end if;
end;
$$;

revoke all on function public.mconline_ender_chest(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.mconline_ender_chest(uuid, text, jsonb) to service_role;
