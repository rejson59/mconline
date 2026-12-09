# Logowanie RejHub bez opuszczania MC Online

## Zmiana

Przycisk **Konto RejHub…** otwiera w grze formularz loginu i hasła (również dotychczasowego PIN-u). Używa istniejącego `community_login(p_username,p_pin)` w tej samej bazie co RejHub. Nie tworzy drugiego konta. Sesje Vercel i GitHub Pages pozostają osobne; automatycznego SSO między domenami nie deklarujemy.

Moduł konta jest teraz częścią kompilacji. Usunięto zależność od zdalnego `/js/rejson-account.js` i starego przekierowania `/logowanie`. Pomoc/rejestracja i zarządzanie kontem otwierają RejHub w nowej karcie, bez tokenu ani hasła w URL.

## Granice bezpieczeństwa

- Formularz dostępny tylko na dokładnym produkcyjnym originie `https://rejson59.github.io`; plik, lokalny podgląd i obce domeny nie wysyłają danych konta.
- Hasło tylko w pamięci formularza/żądania HTTPS POST; nie trafia do logów, URL, zapisów świata ani local/sessionStorage. Pole jest czyszczone przy wysłaniu.
- Opaque token tylko w istniejącym magazynie sesji `rejson_community_session_v1`. Nazwa w odpowiedzi logowania/pamięci nie jest dowodem tożsamości: przed zapisaniem sesji i przy jej odczycie wymagane jest serwerowe `mconline_identity`. React otrzymuje tylko potwierdzoną nazwę. Transport chmury nadal niezależnie weryfikuje konto.
- Timeout, anulowanie po zamknięciu, blokada podwójnego wysłania, odrzucanie spóźnionych odpowiedzi po zmianie sesji, komunikaty bez treści błędów backendu.
- Zachowane rozłączenie projektu i jego świadome ponowne połączenie. Brak automatycznego przekierowania, gdy sesja zniknie w trakcie logowania.
- Bez migracji, resetów, zmiany namespace/CAS, importu ani usuwania zapisów urządzenia. Bez zmian hostingu, CORS ani konfiguracji RejHub.

## Weryfikacja

- `npm run typecheck`, `npm run test:account` (28 grup), `npm run test:cloud` (26 grup), `npm run build`.
- `npm run test:browser:account`: produkcyjny HTML, desktop i mobilny viewport, syntetyczne konta i przechwycone RPC. Logowanie bez nawigacji/zdalnego helpera, focus trap z polami, potwierdzona nazwa, rozłączenie/reconnect, offline/retry, zmiana konta podczas oczekującej odpowiedzi, wylogowanie, zachowane światy/profil, brak hasła w storage i sekretów w URL. Plik/obcy origin: brak formularza i żądań konta.
- Definicje wdrożonych `community_login` i `mconline_identity` oraz uprawnienia wykonania roli anon sprawdzone odczytem metadanych. Nie odczytywano haseł, sesji ani danych użytkowników.
- Testy nie wykorzystują prawdziwego hasła właściciela; zalogowanie jego kontem ani fizyczny telefon nie są deklarowane jako sprawdzone.
- Raport postępu zregenerowany z przypiętego korpusu; zmiana kont nie stanowi pomiaru zgodności Minecraft 1:1 i nie zwiększa procentu.
