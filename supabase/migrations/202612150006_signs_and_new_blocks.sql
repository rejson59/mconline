-- Additive migration 4.50:
-- 1) Expand block writer bounds to 0..586 (B.ENDER_CHEST = 585, B.OBSERVER_ON = 586)
--    preserving deployed capability/plot checks, locks, CAS/version handling and ACLs verbatim.
-- 2) Add persistent server-wide custom oak signs table (`blockcraft_signs`) and fenced RPC.

do $$
declare signature text; definition text;
  bound_584 constant text := 'e.id not between 0 and 584';
  bound_573 constant text := 'e.id not between 0 and 573';
  bound_518 constant text := 'e.id not between 0 and 518';
  bound_511 constant text := 'e.id not between 0 and 511';
  new_bound constant text := 'e.id not between 0 and 586';
begin
  foreach signature in array array[
    'public.blockcraft_write_blocks(text,text,jsonb)',
    'public.blockcraft_city_write_blocks(text,text,jsonb)'
  ] loop
    if to_regprocedure(signature) is null then continue; end if;
    definition := pg_get_functiondef(signature::regprocedure);
    if array_length(string_to_array(definition, bound_584), 1) = 2 then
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

create table if not exists public.blockcraft_signs (
  world text not null,
  dim text not null default 'o' check (dim in ('o', 'n', 'e')),
  x integer not null,
  y integer not null,
  z integer not null,
  lines jsonb not null default '["","","",""]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (world, dim, x, y, z)
);

alter table public.blockcraft_signs enable row level security;

create or replace function public.mconline_sign_set(
  p_world text,
  p_dim text,
  p_x integer,
  p_y integer,
  p_z integer,
  p_lines jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_dim text := case when p_dim in ('o', 'n', 'e') then p_dim else 'o' end;
  clean_lines jsonb;
  i integer;
  line_val text;
  arr text[] := array['', '', '', ''];
begin
  if p_world not in ('public', 'city') then
    raise exception 'Nieprawidłowy świat.';
  end if;
  if p_lines is null then
    delete from public.blockcraft_signs
      where world = p_world and dim = clean_dim and x = p_x and y = p_y and z = p_z;
    return jsonb_build_object('ok', true, 'deleted', true);
  end if;
  if jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Nieprawidłowy tekst tabliczki.';
  end if;
  for i in 0..3 loop
    line_val := coalesce(p_lines ->> i, '');
    arr[i + 1] := left(regexp_replace(line_val, '[\r\n\t]+', ' ', 'g'), 20);
  end loop;
  clean_lines := to_jsonb(arr);
  insert into public.blockcraft_signs (world, dim, x, y, z, lines, updated_at)
  values (p_world, clean_dim, p_x, p_y, p_z, clean_lines, now())
  on conflict (world, dim, x, y, z)
  do update set lines = excluded.lines, updated_at = now();
  return jsonb_build_object('ok', true, 'lines', clean_lines);
end;
$$;

revoke all on function public.mconline_sign_set(text, text, integer, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.mconline_sign_set(text, text, integer, integer, integer, jsonb) to service_role;
