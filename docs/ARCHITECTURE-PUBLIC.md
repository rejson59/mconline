# Architektura publicznego multiplayera (od 4.45.2)

Publiczny survival i Miasto nie mają gospodarza ani otwartego RLS dla `anon`. Cały ruch
wieloosobowy przechodzi przez jedną Edge Function i chronione RPC w Postgresie.

```
przeglądarka (NetSession/PublicServer, src/game/online.ts)
        │  fetch, sesja konta (RejHub / mconline_identity)
        ▼
supabase/functions/mconline-gateway/index.ts   (ORIGIN: rejson59.github.io, body ≤ 512 KB)
        │  service_role, walidacja każdego argumentu
        ▼
Postgres: SECURITY DEFINER RPC + tabele world-scoped
```

## Bramka (mconline-gateway)

Operacje: `join` / `replace` / `leave` / `poll` / `read` / `profile` / `rpc`.

* Tożsamość pochodzi wyłącznie z `mconline_identity` (token konta) — `p_account`,
  `p_username`, `p_session` są wstawiane przez bramkę, nigdy nie przyjmowane z żądania.
* `leave` (z profilem) i `profile` trafiają do `mconline_profile` (CAS zapisu ekwipunku).
* `poll` = jeden round-trip `mconline_poll` (obecność + skrzynka nadawcza).
* Lista `op:'rpc'` dla stanu wspólnego: `mconline_chest`, `mconline_mobs`,
  `mconline_mob_action`, `mconline_pvp` — argumenty przepisywane są na
  `(p_account, p_username, p_session, p_world, p_args)`. Reszta RPC (działki, zapisy,
  tabliczki, dropy, ender chest) ma własne gałęzie z kluczem capability wstawianym
  serwerowo (`member.capability`).
* Błędy: `P0410` → 409 `PROFILE_CONFLICT`, `P0409` → 409 `ACCOUNT_IN_USE`
  (zajęta sesja konta), przekroczenie rozmiaru → 413.

## Stan wspólny (RPC)

| RPC | Rola |
| --- | --- |
| `mconline_poll` | dotknięcie lease + skrzynka wiadomości (`pos`, `edits`, `drops`, `pvp`, `chat`, `tpa`, `bye`, `trade`, `sign` — tylko te typy), rewizje bloków/działek/dropów |
| `mconline_chest` | skrzynie wspólne: `open`/`commit` z CAS po `revision`, replay ACK nie powtarza depozytu |
| `mconline_mobs` | wymiana regionów mobów: symulacja własna, koordynacja `owner`+`epoch`, lease 5 s, zawłaszczenie tylko gdy właściciel nieaktywy poza ±1 regionem (histereza), **dostarczone trafienia są kasowane** po jednej wymianie |
| `mconline_mob_action` | zapis regionu mobów: CAS po `revision`+`mconline_base`; wersja „damage-only” (commit bez WAL/preflightu) i pełna (efekty: łup/edycje) |
| `mconline_pvp` | **serwerowy licznik trafień**: walidacja broni/enchantów/kierunku/jednostkowego wektora/`at` (±2,5 s), lot strzały 22–48, limit 12 trafień na nadawcę na 2 s (z ostrzeżeniem), wpis do skrzynki odbiorcy `{t:'pvp',to,hit,from,name}` |
| `mconline_profile` | CAS zapisu profilu (`mconline_guard`/`mconline_base`/`mconline_save`), walidacja ekwipunku, potwierdzenia odbioru w `inv[48]` (do 200 najnowszych, walidacja UID) |

Kolejność blokad w transakcjach jest stała (profil → skrzynia/region → inbox), więc
równoległe operacje nie zakleszczają się.

## Klient (src/game)

* **Kolejka mobów** (`Game.runSharedMobAction`/`flushMobBuckets`): akcja (atak, wybuch)
  działa optymistycznie na proxy świata — wejście nigdy nie jest zamrażane. Obrażenia z
  jednego ticka łączą się w jeden `commitMobDamageBucket` (bez preflightu); łup/edycje
  albo śmierć z łupem eskalują do `commitMobBucket` (preflight → `commitSharedMobs` →
  rollback przy błędzie). Współdzielone `mobLoot` nie zapisuje profilu przy każdym
  trafieniu — zapis dzieje się przy potwierdzeniu/transferze.
* **Potwierdzenia odbioru** (`notePickupReceipt`, TTL = 2× czas życia dropu, cap 200)
  jadą w ogonie profilu (`inv[48]`) i chronią przed podwójnym kredytem przy retransmisji.
* **PvP**: `sendCombat` wysyła tylko `mconline_pvp` (bez fallbacku na `send`) — trafienia
  są więc serwerowo limitowane i rozliczane przez skrzynkę; odbiorca deduplikuje po UID.
* **Signy/teleporty/wymiany**: wiadomości `sign`/`trade` przechodzą przez `mconline_poll`
  (lista dozwolonych typów; `from`/`name` są stemplowane serwerowo).

## Migracje

Kolejność odtwarzania bazy: `supabase/schema/baseline.sql`, potem wszystko z
`supabase/migrations/` chronologicznie (`…202612150001` → `202612150002` →
`202612150004/6/7` → `202612170001` → `202612170002` → `202612180001_pvp_and_mob_polish.sql`),
na końcu `supabase/functions/`. Testy SQL (PGlite) i chmurowe zaciągają migracje po
ścieżce — patrz `scripts/test-shared-state-sql.mjs`, `scripts/test-shared-mobs-sql.mjs`
i `.harness/cloud.ts`.

**Źródłem prawdy dla RPC jest ostatnia migracja, która daną funkcję tworzy.**
Postgres nadpisuje funkcję w całości, więc „wygrywa ostatnia migracja” — każda
zmiana `mconline_poll` (np. nowy typ wiadomości) musi być **nową migracją z pełną
definicją**, nigdy edycją starej. Testy pinują końcowy kształt: `now_ms`,
walidacja `_mid`, typy wiadomości (`scripts/test-shared-state-sql.mjs`) oraz
lista typów mobów (`scripts/test-shared-mobs-sql.mjs`).
