/** Direct login to the existing RejHub account RPC. No new users, passwords
 * persisted, cross-origin session transfer, or game-save mutations. */
import { ACCOUNT_DB, ACCOUNT_ANON } from './accountWorlds';
import { accountOriginSupported, type RejsonAccountBridge } from './communityAccount';
export const SHARED_SESSION_KEY = 'rejson_community_session_v1';
export const REJHUB_LOGIN_URL = 'https://rejhub.vercel.app/logowanie';
type Session = { token: string; username: string };
export class AccountLoginError extends Error {}
function changed(win: Window, name: string) { const event = win.document.createEvent('Event'); event.initEvent(name, false, false); win.dispatchEvent(event); }
function stored(win: Window): Session | null {
  try {
    const value = JSON.parse(win.localStorage.getItem(SHARED_SESSION_KEY) || 'null');
    return value && typeof value.token === 'string' && value.token.length >= 16 && value.token.length <= 512 ? value : null;
  } catch { return null; }
}
const headers = { apikey: ACCOUNT_ANON, Authorization: `Bearer ${ACCOUNT_ANON}`, 'Content-Type': 'application/json' };
async function identity(token: string, signal: AbortSignal, request: typeof fetch) {
  const response = await request(`${ACCOUNT_DB}/rest/v1/rpc/mconline_identity`, { method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', headers, body: JSON.stringify({ p_token: token }), signal });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new AccountLoginError('Nie można potwierdzić konta. Spróbuj ponownie.');
  const value = await response.json();
  if (!value || !/^[a-f0-9-]{36}$/.test(value.id) || typeof value.username !== 'string' || !value.username.trim()) throw new AccountLoginError('Nie można potwierdzić konta. Spróbuj ponownie.');
  return { username: value.username as string };
}
export async function loginAccount(win: Window, username: string, password: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<{ username: string }> {
  if (!accountOriginSupported(win.location.origin)) throw new AccountLoginError('Otwórz produkcyjną stronę MC Online, aby się zalogować.');
  username = username.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,23}$/.test(username) || !password || new TextEncoder().encode(password).length > 72) throw new AccountLoginError('Wpisz login RejHub (3–24 znaki) i hasło lub dotychczasowy PIN. Hasło: maksymalnie 72 bajty.');
  try {
    const before = win.localStorage.getItem(SHARED_SESSION_KEY);
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
    const response = await request(`${ACCOUNT_DB}/rest/v1/rpc/community_login`, { method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', headers, body: JSON.stringify({ p_username: username, p_pin: password }), signal: deadline });
    password = '';
    if (!response.ok) {
      if (response.status === 429) throw new AccountLoginError('Za dużo prób logowania. Odczekaj i spróbuj ponownie.');
      if (response.status >= 500) throw new AccountLoginError('Serwer kont jest chwilowo niedostępny. Spróbuj ponownie.');
      throw new AccountLoginError('Nieprawidłowy login lub hasło albo konto jest czasowo zablokowane. Użyj danych z RejHub.');
    }
    const value = await response.json();
    if (!value || typeof value.token !== 'string' || value.token.length < 16 || value.token.length > 512) throw new AccountLoginError('Nie można potwierdzić konta. Spróbuj ponownie.');
    const verified = await identity(value.token, deadline, request);
    if (!verified) throw new AccountLoginError('Nie można potwierdzić konta. Spróbuj ponownie.');
    deadline.throwIfAborted();
    // A logout/account switch in another tab must win over an old login reply.
    if (win.localStorage.getItem(SHARED_SESSION_KEY) !== before) throw new AccountLoginError('Sesja zmieniła się w innej karcie. Spróbuj ponownie.');
    const encoded = JSON.stringify({ token: value.token, username: verified.username });
    win.localStorage.setItem(SHARED_SESSION_KEY, encoded);
    if (win.localStorage.getItem(SHARED_SESSION_KEY) !== encoded) throw new AccountLoginError('Nie można zapisać sesji w tej przeglądarce.');
    changed(win, 'rj:session-change');
    return verified;
  } catch (error) {
    // Only our fixed messages reach the UI, never backend error bodies/echoes.
    if (error instanceof AccountLoginError) throw error;
    throw new AccountLoginError('Nie udało się zalogować. Sprawdź połączenie i pamięć przeglądarki, potem spróbuj ponownie.');
  } finally { password = ''; }
}
/** Installed before React mounts. Independent of the old login-page redirect
 * and of loading a remote helper. Existing same-origin sessions still work. */
export function installDirectAccount(win: Window, request: typeof fetch = fetch): void {
  if (!accountOriginSupported(win.location.origin) || win.RejsonAccount) return;
  const provider: RejsonAccountBridge = {
    async getSession() {
      const session = stored(win);
      if (!session) return null;
      const verified = await identity(session.token, AbortSignal.timeout(12000), request);
      if (stored(win)?.token !== session.token) return null;
      return verified ? { ...verified, token: session.token } : null;
    },
    open() { win.location.assign(REJHUB_LOGIN_URL); },
    subscribe(callback) {
      const storage = (event: StorageEvent) => { if (event.key === SHARED_SESSION_KEY || event.key === null) callback(); };
      win.addEventListener('storage', storage); win.addEventListener('rj:session-change', callback);
      return () => { win.removeEventListener('storage', storage); win.removeEventListener('rj:session-change', callback); };
    },
  };
  win.RejsonAccount = Object.freeze(provider);
  changed(win, 'rj:account-ready');
}
