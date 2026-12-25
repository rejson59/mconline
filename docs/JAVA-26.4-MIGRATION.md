# Migracja do Minecraft Java 26.4 — etap 1 (przypięcie referencji)

Stan na **2026-12-18**. Cel parności podniesiony z Java 26.3 do **Java Edition 26.4** (stabilne wydanie z 2026-12-08). **26.4.1** (2026-12-17) jest nowszym stabilnym patchem; jego korpus receptur i tagów przedmiotów jest **bajtowo identyczny** z 26.4 (porównanie SHA-256 2026-12-18), więc cel pozostaje **26.4** zgodnie z decyzją, a różnica nie wpływa na żadne porównanie danych.

**To nie jest ukończony port Minecrafta 26.4.** Działająca gra ma wydanie treści 4.52.8 i dotychczasowy zakres porównań 1.20.4. Nie zmieniono etykiety gry na „zgodna z 26.4” ani formatów zapisów.

## Co rzeczywiście wykonano

1. **Sprawdzono wykaz wydań** (`versions/data.json` w mirrorze `misode/mcmeta`): 26.4 (2026-12-08) i 26.4.1 (2026-12-17) to stabilne wydania; 26.4.1 jest najnowsze. Źródła przypięto do commitów w [java-reference.lock.json](java-reference.lock.json): `misode/mcmeta` `88c34457d51e355d4539d2aec79e4ba508cda173` („Update summary for 26.4”), `InventivetalentDev/minecraft-assets` `321e891bceb9b9ce44d968a55891e7a9da4c6add` („Create/Update assets for version 26.4”). To metadane mirrorów, nie uruchomiony oficjalny klient.
2. **Pobrano i zweryfikowano korpus** do ignorowanego `.cache/minecraft-reference/26.4/`: **2107 receptur**, **241 tagów przedmiotów**, metadane wersji, wykaz wydań i indeks **28 964 ścieżek** plików mirrera zasobów (SHA-256 w locku). Raport: [benchmarks/java-26.4-audit.json](benchmarks/java-26.4-audit.json).
3. **Porównano 26.3 → 26.4** (te same agregaty, oba przypięte commity):
   - **Receptury 2042 → 2107**: +65, 0 usuniętych, 0 zmienionych. Nowe rodziny: **śnieżne cegły** (`snow_bricks` + płyty/schody/mury), **cegły z ubitego lodu** i **chiseled_packed_ice**, **kalcyt** (polerowany, cegły, filar, płyty/schody/mury) oraz **13 receptur warzelniczych mrozu** (freezing/ice ball). Zapis `26.3` vs `26.4` dla istniejących receptur jest identyczny semantycznie.
   - **Tagi przedmiotów 236 → 241**: +5 (`frostbite_preferred_weapons`, `jukebox_containers`, `knocks_back_players_even_with_zero_damage`, `sheep_wool_dyes`, `sulfur_cube_archetype/cold`), 6 zmienionych (`slabs`, `stairs`, `walls` + 3 tagi siarki).
   - **Komponenty przedmiotów 1658 → 1686**: +28 nowych przedmiotów (m.in. `ice_ball`, `ice_crystal`, `brittle_ice`, `frostbite_spawn_egg`, rodzina kalcytu). Zmiana u **wszystkich** istniejących wpisów to jedno nowe pole `minecraft:dispense_behavior`; pola `minecraft:tool` i `minecraft:max_damage` narzędzi są **identyczne** — prędkości kopania i trwałość 26 narzędzi w grze nie zmieniają się.
   - **Tagi bloków**: `mineable/pickaxe` dodał nowe bloki lodowe/kalcytowe (i rozwinął `#walls` do listy jawnej), `mineable/shovel` dodał cegły śnieżne; pozostałe reguły narzędzi bez zmian.
   - **Drzewo zasobów** (blob-SHA): +889 plików (25 blockstates, 76 modeli, 61 tekstur, 280 dźwięków, 28 item models…), −36, ~1952 zmienionych (w tym 1511 struktur i 99 plików worldgen — zimowa zawartość 26.4). **Z modeli zmieniły się tylko `jukebox.json` i `snow_height2.json`** — przypięte porównania geometrii/UV dębowego włazu i pozycji (katalog `java-cube-display-26.3`) pozostają ważne: ich pliki modeli są bajtowo identyczne w 26.4 (stąd przestempowanie `comparison.target` w `parity-scope.json` jest uczciwe).
4. **Przepięto tooling**: `docs/survival-reference.lock.json` (ten sam commit; naprawiono też martwy ścieżkę API tagów bloków `tag/block/…` → `data/tag/block/…`), katalog fixtures `.harness/fixtures/survival-26.4/`, raport audytu `java-26.4-audit.json` (nazwa wynika z celu), `docs/parity-scope.json` i receipt `docs/benchmarks/parity-progress.json` (regeneracja `npm run progress:audit`). Wygenerowane `survivalRecipes.generated.ts` / `survivalMining.generated.ts` zmieniły **tylko nagłówek** — dane receptur i narzędzi są identyczne.
5. **Oficjalny PIN** (`scripts/reference-official-pin.mjs`) podniesiony do 26.4: manifest `939140a66838424aa7b3e2e2457bdfba2577f29c`, client.jar `4c2bf9e253762186ec9d85a4583ace96caa2a82e` (42 626 456 B), asset index `36` — odczytane z **mirrera manifestu** w `InventivetalentDev/minecraft-assets` (plik `26.4.json`), nie z hostów Mojanga. Kontrakt `validateManifest` bez zmian.

## Odtworzenie

```sh
npm run reference:sync    # pobiera artefakty ze wskazanych commitów i sprawdza SHA-256
npm run reference:audit   # ponawia porównanie offline; brak cache jest błędem
npm run reference:survival # regeneruje fixtures 26.4 i pliki generowane
npm run progress:audit    # regeneruje receipt parity (target 26.4)
npm run test:reference    # regresje narzędzia; bez cache i sieci
```

## Czego nie wykonano — granice

- **Nie uruchomiono oficjalnego klienta**; to nadal porównania danych mirrorów i własne regresje, nie dowód zachowania 26.4.
- **26.4.1 nie jest celem** (korpor identyczny); gdyby kolejny patch zmienił dane, cel podnosimy jawnie po audycie różnic.
- **Zawartość 26.4 nie jest zaimplementowana**: cegły śnieżne/lodowe, kalcyt, warzenie mrozu (freezing/ice ball), mob `frostbite`, `soulshale`, worldgen jaskini lodowe i dźwięki to otwarta kolejka — patrz [ROADMAP-MC.md](ROADMAP-MC.md).
- Nie zmieniono kodu silnika, danych backendu ani zapisów w tym etapie. Nie deklarujemy pełnej zgodności 1:1 z 26.4.
