import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ProjectAccount, type AccountState } from '../game/communityAccount';
import { AccountLoginError, loginAccount, REJHUB_LOGIN_URL } from '../game/directAccount';

/** Existing RejHub account, not a separate MC registration system. */
export default function CommunityAccount({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<AccountState>({ view: 'checking', identity: null, message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<ProjectAccount | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const account = new ProjectAccount(window, setState); controller.current = account; account.start();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onClose(); return; }
      if (event.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]'));
      const first = items[0], last = items[items.length - 1];
      if (!first) { event.preventDefault(); panel.current.focus(); return; }
      if (!panel.current.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { pending.current?.abort(); pending.current = null; if (password.current) password.current.value = ''; account.dispose(); controller.current = null; window.removeEventListener('keydown', keydown, true); previous?.focus(); };
  }, [onClose]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current || !controller.current) return;
    const attempt = new AbortController(); pending.current = attempt;
    const name = username.current?.value ?? '', secret = password.current?.value ?? '';
    if (password.current) password.current.value = '';
    setError(''); setSubmitting(true);
    try {
      await loginAccount(window, name, secret, attempt.signal);
      if (!attempt.signal.aborted) await controller.current?.refresh(true, false);
    } catch (reason) {
      if (!attempt.signal.aborted) setError(reason instanceof AccountLoginError ? reason.message : 'Nie udało się zalogować. Spróbuj ponownie.');
    } finally {
      if (pending.current === attempt) { pending.current = null; setSubmitting(false); }
    }
  };
  const busy = state.view === 'checking' || state.view === 'opening' || submitting;
  return <div className="absolute inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/80 p-3" role="presentation">
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="community-title" className="my-auto w-full max-w-md border-2 border-black bg-[#272119] p-5 text-white shadow-2xl">
      <div className="flex items-center justify-between gap-3"><h2 id="community-title" className="mc-text text-xl">Konto RejHub</h2><button type="button" className="mc-btn !w-auto !px-3" onClick={onClose} aria-label="Zamknij konto">✕</button></div>
      <p className="my-3 text-sm text-white/80">Wpisz ten sam login i hasło co na RejHub. Nie tworzysz nowego konta. Sesja na rejhub.vercel.app jest osobna — tutaj logujesz się bez opuszczania gry.</p>
      <p className="mb-3 text-sm text-amber-100">Bez konta możesz grać jednoosobowo na tym urządzeniu. Konto udostępnia światy w chmurze i multiplayer. Światy, ekwipunek i działki pozostają przypisane do tego samego konta. Światy gościa znajdziesz po rozłączeniu projektu; nie usuwamy ich.</p>
      {state.view === 'checking' && <p role="status">Sprawdzam konto…</p>}
      {state.view === 'connected' && state.identity ? <div>
        <p>Potwierdzone konto: <strong>{state.identity.username}</strong>.</p>
        <a className="mt-3 inline-block underline" href={REJHUB_LOGIN_URL} target="_blank" rel="noopener noreferrer">Zarządzaj kontem na RejHub</a>
        <button type="button" className="mc-btn mt-3" onClick={() => { pending.current?.abort(); setError(''); controller.current?.disconnect(); }}>Rozłącz ten projekt</button>
        <p className="mt-2 text-xs text-white/75">Rozłączenie zatrzymuje dostęp tej gry do konta; nie wylogowuje RejHub ani innych projektów.</p>
      </div> : state.view === 'unsupported' ? <div>
        <p role="status">Logowanie jest dostępne na produkcyjnej stronie MC Online, nie w podglądzie ani lokalnym pliku.</p>
        <a className="mt-3 inline-block underline" href="https://rejson59.github.io/mconline/">Otwórz MC Online</a>
      </div> : <form onSubmit={event => { void submit(event); }} className="mt-3 space-y-3" aria-label="Logowanie kontem RejHub">
        <label className="block text-sm" htmlFor="mc-account-username">Login RejHub</label>
        <input ref={username} id="mc-account-username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={24} pattern={"[A-Za-z0-9][A-Za-z0-9_.\\-]{2,23}"} disabled={busy} className="w-full border border-white/40 bg-black/60 p-3 text-base text-white" />
        <label className="block text-sm" htmlFor="mc-account-password">Hasło lub dotychczasowy PIN</label>
        <input ref={password} id="mc-account-password" name="password" type="password" autoComplete="current-password" required maxLength={72} disabled={busy} className="w-full border border-white/40 bg-black/60 p-3 text-base text-white" />
        <button type="submit" className="mc-btn mc-btn-primary" disabled={busy}>{submitting ? 'Loguję…' : 'Zaloguj się'}</button>
        <p className="text-xs text-white/75">Hasła nie zapisujemy w grze. Formularz łączy się bezpośrednio z istniejącym serwerem kont przez HTTPS.</p>
        <a className="inline-block text-sm underline" href={REJHUB_LOGIN_URL} target="_blank" rel="noopener noreferrer">Nie masz konta? Utwórz je na RejHub</a>
      </form>}
      {state.view === 'unavailable' && <button type="button" className="mc-btn mt-3" disabled={submitting} onClick={() => { void controller.current?.refresh(false); }}>Sprawdź zapisaną sesję ponownie</button>}
      {error && <p className="mt-3 text-sm text-red-200" role="alert">{error}</p>}
      {state.message && <p className="mt-3 text-sm text-amber-100" role="status">{state.message}</p>}
    </div>
  </div>;
}
