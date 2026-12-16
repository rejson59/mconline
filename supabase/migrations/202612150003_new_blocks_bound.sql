-- Additive compatibility before clients can write expanded building block IDs 519–572.
-- Preserves deployed capability/plot checks, locks, CAS/version handling and ACLs verbatim.
do $$
declare signature text; definition text;
  old_bound constant text := 'e.id not between 0 and 518';
  older_bound constant text := 'e.id not between 0 and 511';
  new_bound constant text := 'e.id not between 0 and 573';
begin
  foreach signature in array array[
    'public.blockcraft_write_blocks(text,text,jsonb)',
    'public.blockcraft_city_write_blocks(text,text,jsonb)'
  ] loop
    if to_regprocedure(signature) is null then continue; end if;
    definition := pg_get_functiondef(signature::regprocedure);
    if array_length(string_to_array(definition, old_bound), 1) = 2 then
      execute replace(definition, old_bound, new_bound);
    elsif array_length(string_to_array(definition, older_bound), 1) = 2 then
      execute replace(definition, older_bound, new_bound);
    elsif array_length(string_to_array(definition, new_bound), 1) <> 2 then
      raise exception 'Unexpected block writer validation: %; refusing to replace function.', signature;
    end if;
  end loop;
end $$;
