-- 4.52.13 „Ożywione moby”: walidator współdzielonych mobów akceptuje WSZYSTKIE
-- typy MobType klienta (32), nie tylko starą listę 14. Stara lista odrzucała
-- CAŁĄ wymianę regionu komunikatem „Nieprawidłowa encja.”, gdy w regionie był
-- jakikolwiek mob spoza niej (koń, kałamarnica, pillager, wielbłąd, warden,
-- bagniak…) – wszystkie moby w regionie wtedy zamarzały, a ciosy wycofywały się
-- z błędem przy każdym trafieniu (zgłoszenie: „moby nie ruszają się i nie można
-- z nimi walczyć”). Lista musi iść w parze z typem MobType klienta;
-- scripts/test-shared-mobs-sql.mjs pilnuje tej zgodności behawioralnie, więc
-- nowy mob nie zablokuje regionów przy następnej aktualizacji. Dodatek bez
-- resetów i bez zmian danych.
create or replace function public.mconline_validate_mobs(p_mobs jsonb) returns void language plpgsql set search_path=pg_catalog,public as $$
declare m jsonb; v jsonb;
begin
 if jsonb_typeof(p_mobs) is distinct from 'array' or jsonb_array_length(p_mobs)>64 or octet_length(p_mobs::text)>120000 then raise exception 'Nieprawidłowa populacja.'; end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_mobs))<>jsonb_array_length(p_mobs) then raise exception 'Powtórzone ID encji.'; end if;
 for m in select value from jsonb_array_elements(p_mobs) loop
  if coalesce(m->>'id','') !~ '^[a-zA-Z0-9_:-]{1,160}$' or coalesce(m->>'type','') not in ('pig','cow','sheep','chicken','wolf','villager','golem','zombie','skeleton','creeper','spider','enderman','slime','ghast','horse','cat','squid','dolphin','blaze','wither_skeleton','pillager','ravager','wandering_trader','piglin','hoglin','zombified_piglin','glow_squid','axolotl','goat','warden','camel','bogged') or jsonb_typeof(m->'state') is distinct from 'object' then raise exception 'Nieprawidłowa encja.'; end if;
  for v in select m->'pos' union all select m->'vel' union all select m->'home' loop
   if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)<>3 or exists(select 1 from jsonb_array_elements(v) a where jsonb_typeof(a)<>'number' or abs(a::text::numeric)>1000000) then raise exception 'Nieprawidłowy wektor encji.'; end if;
  end loop;
 end loop;
end $$;
revoke all on function public.mconline_validate_mobs(jsonb) from public,anon,authenticated;
