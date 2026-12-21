# Roadmapa w stylu Mojang — skąd jesteśmy i co budujemy dalej

## Zasada (stała)

1. **Ustalamy najbliższą wersję gry** – uczciwie, po poziomie treści, nie po etykiecie UI.
2. **Sprawdzamy, co zmieniło się w następnej oficjalnej aktualizacji Minecrafta**
   (kolejność historii: 1.13 → 1.14 → … → 1.21 → 26.x → 26.3 → 26.4).
3. **Budujemy dokładnie tę aktualizację** jako kolejny patch `4.x.y` — bez pytania
   o kierunek. Changelog prowadzimy jak u Mojanga: `RELEASE_HIGHLIGHTS`
   w `src/utils/version.ts` (kazdy wpis = jedna aktualizacja Mojang albo jej część).
4. **Powtarzamy**, aż dogonimy cel parności: **Java 26.4**
   (`docs/parity-scope.json`, corpus przypięty w `.cache/minecraft-reference/26.4/`).

## Uczciwa mapa (stan na 4.52.14)

| Warstwa | Poziom | Dowód |
| --- | --- | --- |
| UI / tekstury / modele | **1.20.4** | `MINECRAFT_TARGET`, HUD, ekrany Java — wzorzec wyglądu |
| Głębia systemów | **~1.16–1.17** | redstone prawie pełny, wioski 1.14, netherite, Kres + Smok, enchant/brewing/kowadło |
| Zawartość świata | **~1.14–1.20.5** | 4.52.1 dołożył ocean (1.13), 4.52.2+4.52.3 najeźdźców i resztę1.14, 4.52.4 pigliny (1.16), 4.52.5 jaskinie i klify (1.17), 4.52.6 głęboki mrok (1.19), 4.52.7 ślady i opowieści (1.20), 4.52.8 paczki odwagi (1.20.5: torby), 4.52.9 Bagniak, 4.52.10 Buzdygan i 4.52.11 Zatrute strzały (partie 1.21); bez światogenów1.18/1.20 (biomy), brakuje dużej części 1.21+ |
| Cel parności | **Java 26.4** | `docs/parity-scope.json`, `docs/PARITY-PROGRESS.md`, [JAVA-26.4-MIGRATION.md](JAVA-26.4-MIGRATION.md) |

Etykieta **„1.20.4"** w UI opisuje **wzorzec tekstur, modeli i zachowania**
(opis w `MINECRAFT_TARGET`), **nie poziom treści gry**. Poziom treści mierzymy
liczbami w `docs/benchmarks/parity-progress.json` i tu — nie podnosimy
etykiety, dopóki treść jej nie dogoni.

## Kolejka aktualizacji (historia Minecrafta po kolei)

| # | Aktualizacja Minecrafta | Status gry |
| --- | --- | --- |
| 1 | **1.13 – Ocean** (łódki, delfiny, kałamarnice, Lojalność, morskie ruiny) | ✅ **4.52.1** (biom `Ocean` i kałamarnice już były — dołożone braki) |
| 2 | **1.14 – Najeźdźcy** (pillager, patrol, Zły Omen, oblężenia wioski, chorągiewki, ravager, Bohater Wioski) | ✅ **4.52.2 + 4.52.3** (wykuta lada, bambus, rusztowanie, wędrujący kupiec) |
| 3 | **1.16 – Netheryt i Pigliny** (bastiony, pigliny, hogliny, zombifikacja) | ✅ **4.52.4** (netherite był od4.51; zostały strider, kotwica, lodestone, soul speed i biomy krymsko-warpiane) |
| 4 | **1.17–1.18 – Jaskinie i klify** (dripstone, lush caves, ametyst, nowe warstwy świata) | ✅ **4.52.5** (bloki, rudy, pnącza, moby, receptury; światogen 1.18, stalaktyty, utlenianie miedzi i świece OUT) |
| 5 | **1.19 – Deep Dark** (warden, sculk, Ancient City) | ✅ **4.52.6** (6 bloków skulku + receptura, Starożytne miasta z lootem `city`, krzykacz/czujnik/katalizator, sonic i Ciemność, `/locate miasto`; biom Deep Dark, wibracje→redstone, echo-shard i warden digging OUT) |
| 6 | **1.20 – Reszta** (trimy zbroi, wielbłąd, wiśnie, archeologia) | ✅ **4.52.7** (szablony trimów+stół kowalski, wielbłąd, sadzonki wiśni, szczotka/podejrzany piasek/żwir, ozdobny garnek,8 skorup; biom wiśniowy, sniffer, wiszące tabliczki i wzór na modelu OUT) |
| 7 | **1.20.5–1.20.6** (bundle, nowe składniki stackowania) | ✅ **4.52.8** (torba8 slotów/64 szt. z UI i limitem; auto-fill i otwieranie z ekwipunku OUT) |
| 8 | **1.21 – Trial Chambers** (mace, breeze, bogged) | 🟡 **W toku** — 4.52.9: Bagniak i Zatrucie ([BOGGED-4.46.md](BOGGED-4.46.md)), 4.52.10: Buzdygan creative-only ([MACE-4.46.md](MACE-4.46.md)); wichrzyk i komory OUT |
| 9 | **1.21.x → 26.1 → 26.2 → 26.3 → 26.4** | ⬜ cel: **Java 26.4** (cegły śnieżne/lodowe, kalcyt, mroźne warzenie, frostbite — patrz [JAVA-26.4-MIGRATION.md](JAVA-26.4-MIGRATION.md)) |

Kolejne wpisy tej tabeli i wpisy `RELEASE_HIGHLIGHTS` aktualizujemy przy
każdym wydaniu — to jest nasz changelog w stylu Mojang.

## Reguły wydawnicze

- Numeracja: `4.51.x` = patche silnika, `4.52.x` = patche treści (walka → ocean → najeźdźcy…) i poprawki linii 4.46 (`4.52.12` = zapis w chmurze, `4.52.13` = współdzielone moby, `4.52.14` = zegar trafień PvP).
- Każde wydanie: `reference:survival` + `progress:audit` + `npm test` + `npm run build` zielone.
- Bez resetów zapisów; zmiany przedmiotowe nie wymagają migracji Supabase.
- **4.52.2 „Kres"** został anulowany przez audyt — Kres, Elytra, End City, Smok,
  Jajo i Skrzynia Kresu już istnieją; w zamian kolejka poszła w **1.14 Najeźdźcy** (zrobione w4.52.2+4.52.3).
