-- Additive compatibility before clients can write placeable signs (574),
-- pressure plates (575..578), redstone wire (579..580), End Portal frames/portal (581..583),
-- and Dragon Egg (584). Preserves deployed capability/plot checks, locks, CAS/version handling and ACLs verbatim.
do $$
declare signature text; definition text;
  bound_573 constant text := 'e.id not between 0 and 573';
  bound_518 constant text := 'e.id not between 0 and 518';
  bound_511 constant text := 'e.id not between 0 and 511';
  new_bound constant text := 'e.id not between 0 and 584';
begin
  foreach signature in array array[
    'public.blockcraft_write_blocks(text,text,jsonb)',
    'public.blockcraft_city_write_blocks(text,text,jsonb)'
  ] loop
    if to_regprocedure(signature) is null then continue; end if;
    definition := pg_get_functiondef(signature::regprocedure);
    if array_length(string_to_array(definition, bound_573), 1) = 2 then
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
