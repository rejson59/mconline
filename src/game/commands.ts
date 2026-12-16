/**
 * BlockCraft 2.9 „Nowy wygląd” – katalog komend czatu.
 *
 * Wcześniej jedynym opisem komend był długi tekst z `/help`, w którym łatwo
 * było się zgubić – szczególnie na telefonie, gdzie nie ma klawisza `E` ani
 * `Esc`, a wpisanie ukośnika i nazwy z pamięci jest niewygodne. Ten moduł
 * trzyma jedno źródło prawdy: czat pokazuje z niego podpowiedzi i pełną listę
 * (tapnięcie wstawia komendę), a `/help` drukuje to samo w oknie gry.
 *
 * Kategorie są krótkie, żeby lista mieściła się na ekranie telefonu.
 */

export type CommandCategory = 'gracz' | 'świat' | 'przedmioty' | 'punkty' | 'pomoc';

export interface CommandInfo {
  /** Nazwa bez ukośnika, np. `gamemode`. */
  name: string;
  /** Inne nazwy, które rozumie silnik. */
  aliases?: string[];
  /** Pełna składnia bez ukośnika, np. `give <przedmiot> [ilość]`. */
  usage: string;
  /** Jedno zdanie: co robi komenda. */
  description: string;
  /** Gotowy do wpisania przykład. */
  example: string;
  category: CommandCategory;
  /** Słowa, po których też warto znaleźć komendę (polskie nazwy, skróty). */
  keywords?: string[];
}

export const COMMAND_CATEGORIES: { id: CommandCategory; label: string; icon: string }[] = [
  { id: 'gracz', label: 'Gracz', icon: '🧍' },
  { id: 'świat', label: 'Świat', icon: '🌍' },
  { id: 'przedmioty', label: 'Przedmioty i moby', icon: '🎁' },
  { id: 'punkty', label: 'Punkty podróży', icon: '📍' },
  { id: 'pomoc', label: 'Pomoc', icon: '❓' },
];

/**
 * Pełna lista komend silnika. Kolejność w obrębie kategorii jest celowa:
 * najpierw to, po co gracz sięga najczęściej.
 */
export const COMMANDS: CommandInfo[] = [
  { name: 'kopie', aliases: ['backups'], usage: 'kopie', description: 'Pobiera zachowane kopie rozbieżnego postępu. Nie zmienia ekwipunku.', example: '/kopie', category: 'pomoc', keywords: ['zapis', 'odzyskiwanie', 'ekwipunek'] },
  { name: 'dzialka', aliases: ['działka', 'plot'], usage: 'dzialka <menu|tp|info|lista|zajmij|nazwa|dodaj|usun|zwolnij>', description: 'Chronione działki (lub klawisz P dla GUI): zajmowanie, teleportacja, nazwy działek i uprawnienia dla innych graczy.', example: '/dzialka tp', category: 'świat', keywords: ['ochrona', 'teren', 'claim', 'trust', 'uprawnienia', 'nazwa', 'gui', 'tp', 'teleport'] },
  { name: 'handel', aliases: ['trade', 'wymiana'], usage: 'handel <nick|akceptuj|odrzuc|anuluj>', description: 'Bezpieczna wymiana przedmiotów z innym graczem online (trzymaj przedmiot w ręce).', example: '/handel Steve', category: 'gracz', keywords: ['trade', 'wymiana', 'sklep', 'p2p', 'gracz'] },
  {
    name: 'gamemode',
    aliases: ['gm'],
    usage: 'gamemode <survival|creative>',
    description: 'Przełącza tryb przetrwania i kreatywny (można też skrótem „s” i „c”).',
    example: '/gamemode creative',
    category: 'gracz',
    keywords: ['tryb', 'kreatywny', 'przetrwanie', 'mode'],
  },
  {
    name: 'heal',
    usage: 'heal',
    description: 'Uzupełnia zdrowie, głód i powietrze.',
    example: '/heal',
    category: 'gracz',
    keywords: ['lecz', 'zdrowie', 'ulecz'],
  },
  {
    name: 'xp',
    usage: 'xp <ilość>',
    description: 'Dodaje doświadczenie (maksymalnie 5000 naraz).',
    example: '/xp 50',
    category: 'gracz',
    keywords: ['doświadczenie', 'poziom', 'level'],
  },
  {
    name: 'kill',
    usage: 'kill',
    description: 'Kończy życie gracza – odrodzisz się w punkcie startu.',
    example: '/kill',
    category: 'gracz',
    keywords: ['śmierć', 'zabij'],
  },
  {
    name: 'clear',
    usage: 'clear',
    description: 'Czyści cały ekwipunek wraz z paskiem szybkiego wyboru.',
    example: '/clear',
    category: 'gracz',
    keywords: ['wyczyść', 'ekwipunek'],
  },
  {
    name: 'time',
    usage: 'time set <day|noon|night|midnight>',
    description: 'Ustawia porę dnia; przyjmuje też liczbę ticków.',
    example: '/time set night',
    category: 'świat',
    keywords: ['czas', 'dzień', 'noc', 'pora'],
  },
  {
    name: 'weather',
    aliases: ['pogoda'],
    usage: 'weather <clear|rain|thunder>',
    description: 'Ustawia pogodę: bezchmurnie, deszcz/śnieg albo burzę z piorunami.',
    example: '/weather thunder',
    category: 'świat',
    keywords: ['deszcz', 'słońce', 'burza', 'piorun', 'śnieg'],
  },
  {
    name: 'msg',
    aliases: ['w', 'tell'],
    usage: 'msg <nick> <wiadomość>',
    description: 'Wysyła prywatny szept tylko do wybranego gracza online.',
    example: '/msg Ala Hej, chodź na działkę!',
    category: 'gracz',
    keywords: ['szept', 'prywatna', 'whisper', 'wiadomość'],
  },
  {
    name: 'tp',
    usage: 'tp <x> <y> <z>',
    description: 'Teleportuje gracza na podane współrzędne.',
    example: '/tp 100 70 -40',
    category: 'świat',
    keywords: ['teleport', 'przenieś'],
  },
  {
    name: 'spawn',
    usage: 'spawn',
    description: 'Wraca do punktu odrodzenia (z Netheru także do nadświatu).',
    example: '/spawn',
    category: 'świat',
    keywords: ['start', 'odrodzenie', 'dom'],
  },
  {
    name: 'end',
    aliases: ['kres'],
    usage: 'end',
    description: 'Przenosi do wymiaru Kresu (walka ze Smokiem Kresu) albo z powrotem.',
    example: '/end',
    category: 'świat',
    keywords: ['smok', 'dragon', 'kres', 'portal'],
  },
  {
    name: 'stronghold',
    aliases: ['twierdza'],
    usage: 'stronghold',
    description: 'Wskazuje i przenosi do Twierdzy z ramą Portalu Kresu.',
    example: '/stronghold',
    category: 'punkty',
    keywords: ['twierdza', 'portal', 'kres', 'oko'],
  },
  {
    name: 'seed',
    usage: 'seed',
    description: 'Pokazuje ziarno świata – przydatne, by podzielić się mapą.',
    example: '/seed',
    category: 'świat',
    keywords: ['ziarno', 'mapa'],
  },
  {
    name: 'village',
    aliases: ['wioska'],
    usage: 'village',
    description: 'Teleportuje do najbliższej wioski w promieniu czterech chunków.',
    example: '/village',
    category: 'świat',
    keywords: ['wieś', 'mieszkańcy'],
  },
  {
    name: 'locate',
    aliases: ['znajdz'],
    usage: 'locate <kopalnia|krater|portal|świątynia|ruiny|chatka>',
    description: 'Podaje współrzędne najbliższej struktury do 768 bloków, bez teleportowania.',
    example: '/locate kopalnia',
    category: 'świat',
    keywords: ['eksploracja', 'kopalnia', 'krater', 'portal', 'struktury'],
  },
  {
    name: 'give',
    usage: 'give <przedmiot|id> [ilość]',
    description: 'Daje przedmiot lub blok; nazwy są po polsku albo angielsku.',
    example: '/give kilof',
    category: 'przedmioty',
    keywords: ['daj', 'przedmiot', 'blok'],
  },
  {
    name: 'summon',
    aliases: ['przyzwij'],
    usage: 'summon <mob> [zawód]',
    description: 'Przyzywa zwierzę lub potwora (w tym horse, cat, squid); mieszkańcowi można wybrać zawód.',
    example: '/summon horse',
    category: 'przedmioty',
    keywords: ['mob', 'przyzwij', 'spawn', 'kon', 'koń', 'kot', 'kałamarnica'],
  },
  {
    name: 'enchant',
    usage: 'enchant <zaklęcie> [poziom]',
    description: 'Zaklina trzymany przedmiot; bez nazwy wypisuje dostępne zaklęcia.',
    example: '/enchant efficiency 3',
    category: 'przedmioty',
    keywords: ['zaklęcie', 'zaklinanie'],
  },
  {
    name: 'tpa',
    aliases: ['teleport'],
    usage: 'tpa <nick>',
    description: 'Prosi innego gracza o teleportację do niego – on musi zgodzić się.',
    example: '/tpa Ziomek',
    category: 'punkty',
    keywords: ['teleport', 'teleportacja', 'zgub', 'znajdź', 'znajdz', 'razem', 'multiplayer'],
  },
  {
    name: 'tpaccept',
    aliases: ['tpayes'],
    usage: 'tpaccept',
    description: 'Zgadza się na prośbę o teleportację (można też przyciskiem w HUD).',
    example: '/tpaccept',
    category: 'punkty',
    keywords: ['zgoda', 'przyjmij', 'teleport'],
  },
  {
    name: 'tpdeny',
    aliases: ['tpano'],
    usage: 'tpdeny',
    description: 'Odmawia teleportacji i odrzuca prośbę.',
    example: '/tpdeny',
    category: 'punkty',
    keywords: ['odmowa', 'odrzuć', 'odrzuc', 'teleport'],
  },
  {
    name: 'waypoint',
    aliases: ['punkt'],
    usage: 'waypoint <add|list|select|remove> [nazwa|numer]',
    description: 'Dodaje, listuje, wybiera i usuwa punkty podróży (do 12).',
    example: '/waypoint add Baza',
    category: 'punkty',
    keywords: ['punkt', 'nawigacja', 'kompas'],
  },
  {
    name: 'help',
    usage: 'help',
    description: 'Wypisuje wszystkie komendy w oknie czatu.',
    example: '/help',
    category: 'pomoc',
    keywords: ['pomoc', 'komendy', 'lista'],
  },
  {
    name: 'blocks',
    usage: 'blocks',
    description: 'Wypisuje identyfikatory bloków przydatne w /give.',
    example: '/blocks',
    category: 'pomoc',
    keywords: ['bloki', 'id'],
  },
];

/** Normalizacja do porównań: małe litery i bez polskich znaków. */
export function foldCommand(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

export function commandByName(name: string): CommandInfo | undefined {
  const q = foldCommand(name.replace(/^\//, ''));
  return COMMANDS.find((c) => c.name === q || (c.aliases ?? []).includes(q));
}

/**
 * Podpowiedzi do czatu. Puste zapytanie zwraca początek listy (przydatne po
 * samym ukośniku), a trafienia w nazwę są zawsze przed trafieniami w opis.
 */
export function searchCommands(query: string, limit = 6): CommandInfo[] {
  const raw = query.replace(/^\//, '').trim();
  const q = foldCommand(raw);
  if (!q) return COMMANDS.slice(0, limit);
  const scored: { cmd: CommandInfo; score: number }[] = [];
  for (const cmd of COMMANDS) {
    const names = [cmd.name, ...(cmd.aliases ?? [])].map(foldCommand);
    const haystack = foldCommand([cmd.usage, cmd.description, ...(cmd.keywords ?? [])].join(' '));
    let score = 0;
    if (names.some((n) => n === q)) score = 100;
    else if (names.some((n) => n.startsWith(q))) score = 80;
    else if (names.some((n) => n.includes(q))) score = 60;
    else if (haystack.includes(q)) score = 30;
    if (score > 0) scored.push({ cmd, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.cmd.name.localeCompare(b.cmd.name))
    .slice(0, limit)
    .map((s) => s.cmd);
}

/** Wstawia nazwę komendy do pola tekstowego, zostawiając miejsce na argumenty. */
export function applyCommandSuggestion(text: string, cmd: CommandInfo): string {
  const typed = text.replace(/^\//, '');
  // Gdy gracz wpisał już argumenty, nie kasujemy ich – tylko podmieniamy nazwę.
  const parts = typed.split(/\s+/);
  const rest = parts.slice(1).join(' ');
  const hasArgs = rest.length > 0;
  return `/${cmd.name}${hasArgs ? ' ' + rest : ' '}`;
}

export interface ArgSuggestion {
  /** Full text to place into the chat input. */
  value: string;
  /** Short label highlighted in the suggestion bar. */
  label: string;
  /** Brief description. */
  hint: string;
}

const PLOT_SUBS: readonly [string, string][] = [
  ['menu', 'otwórz menu GUI działek (klawisz P)'],
  ['tp', 'teleportuj się na działkę (/dzialka tp [nazwa/nick])'],
  ['zajmij', 'zajmij działkę pod sobą (opcjonalnie z nazwą)'],
  ['nazwa', 'nadaj lub zmień nazwę swojej działki'],
  ['dodaj', 'daj uprawnienia innemu graczowi (/dzialka dodaj <nick>)'],
  ['usun', 'odbierz uprawnienia graczowi (/dzialka usun <nick>)'],
  ['info', 'pokaż właściciela, nazwę i uprawnionych'],
  ['lista', 'pokaż Twoje działki i udostępnione Ci działki'],
  ['zwolnij', 'zwolnij swoją działkę'],
];

/**
 * Native Java-style argument completion when the command name is followed by a space.
 * Suggests subcommands and online player names.
 */
export function suggestCommandArgs(text: string, playerNames: readonly string[] = []): ArgSuggestion[] {
  if (!text.startsWith('/') || !text.includes(' ')) return [];
  const trailingSpace = /\s$/.test(text);
  const raw = text.slice(1).trim();
  const tokens = raw.split(/\s+/);
  const cmd = commandByName(tokens[0]);
  if (!cmd) return [];

  const argIdx = trailingSpace ? tokens.length : tokens.length - 1;
  const prefix = trailingSpace ? '' : foldCommand(tokens[tokens.length - 1] ?? '');
  const baseTokens = trailingSpace ? tokens : tokens.slice(0, -1);
  const joinWith = (arg: string, addSpace = false) => `/${[...baseTokens, arg].join(' ')}${addSpace ? ' ' : ''}`;

  const matchList = (pairs: readonly [string, string][], addSpace = false): ArgSuggestion[] =>
    pairs
      .filter(([k]) => !prefix || foldCommand(k).startsWith(prefix))
      .slice(0, 6)
      .map(([k, hint]) => ({ value: joinWith(k, addSpace), label: k, hint }));

  if (cmd.name === 'dzialka') {
    if (argIdx === 1) return matchList(PLOT_SUBS, true);
    const sub = foldCommand(tokens[1] ?? '');
    if (argIdx === 2 && ['dodaj', 'trust', 'uprawnienia', 'usun', 'untrust'].includes(sub)) {
      return matchList(playerNames.map((n) => [n, 'gracz online'] as [string, string]));
    }
  }
  if (cmd.name === 'gamemode' && argIdx === 1) {
    return matchList([['survival', 'tryb przetrwania'], ['creative', 'tryb kreatywny']]);
  }
  if (cmd.name === 'time') {
    if (argIdx === 1) return matchList([['set', 'ustaw porę dnia']], true);
    if (argIdx === 2 && foldCommand(tokens[1] ?? '') === 'set') {
      return matchList([['day', 'rano'], ['noon', 'południe'], ['night', 'noc'], ['midnight', 'północ']]);
    }
  }
  if (cmd.name === 'weather' && argIdx === 1) {
    return matchList([['clear', 'bezchmurnie'], ['rain', 'deszcz lub śnieg'], ['thunder', 'burza z piorunami']]);
  }
  if ((cmd.name === 'tpa' || cmd.name === 'tp' || cmd.name === 'msg') && argIdx === 1 && playerNames.length) {
    return matchList(playerNames.map((n) => [n, 'gracz online'] as [string, string]), cmd.name === 'msg');
  }
  if (cmd.name === 'handel' && argIdx === 1) {
    const subs: [string, string][] = [
      ['akceptuj', 'zaakceptuj otrzymaną ofertę wymiany'],
      ['odrzuc', 'odrzuć otrzymaną ofertę wymiany'],
      ['anuluj', 'anuluj wysłaną ofertę i odbierz przedmiot'],
      ...playerNames.map((n) => [n, 'zaproponuj wymianę graczowi'] as [string, string]),
    ];
    return matchList(subs);
  }
  return [];
}
