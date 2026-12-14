// Cliente enxuto da API do Supabase (Auth + PostgREST + Functions), sem dependências.
export const config: { supabaseUrl: string; supabaseKey: string; vapidPublicKey: string } =
  (window as any).PAUTA_CONFIG || { supabaseUrl: '', supabaseKey: '', vapidPublicKey: '' };
export const configured = /^https?:\/\//.test(config.supabaseUrl) && !!config.supabaseKey && !config.supabaseUrl.includes('SEU-PROJETO');

const KEY = 'pauta.session';
type Session = { access_token: string; refresh_token: string; expires_at: number; user: any };
let session: Session | null = null;
try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* armazenamento indisponível */ }
const listeners = new Set<() => void>();

function setSession(s: any) {
  session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: s.user } : null;
  try { session ? localStorage.setItem(KEY, JSON.stringify(session)) : localStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((f) => f());
}
export const getUser = () => session?.user ?? null;
export const onAuthChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

const TRANSLATE: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar (verifique a caixa de entrada).'],
  [/already registered/i, 'Este e-mail já tem cadastro. Use "Entrar".'],
  [/signups? (are )?(not allowed|disabled)/i, 'Novos cadastros estão desativados.'],
  [/password should be at least/i, 'A senha é curta demais.'],
  [/failed to fetch|networkerror|load failed/i, 'Sem conexão. Verifique a internet e tente de novo.'],
  [/violates foreign key.*package/i, 'Este pacote está em uso.'],
  [/violates check constraint/i, 'Há um valor inválido no formulário.'],
  [/duplicate key/i, 'Registro duplicado.'],
];
export const errorText = (e: any) => {
  const m = String(e?.message || e);
  return TRANSLATE.find(([r]) => r.test(m))?.[1] ?? m;
};

async function raw(path: string, init: RequestInit & { token?: string } = {}) {
  const headers: any = { apikey: config.supabaseKey, 'Content-Type': 'application/json', ...(init.headers || {}) };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(config.supabaseUrl.replace(/\/$/, '') + path, { ...init, headers });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err: any = new Error(data?.message || data?.msg || data?.error_description || data?.error || `Erro ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

let refreshing: Promise<void> | null = null;
async function token(): Promise<string> {
  if (!session) throw new Error('Sessão encerrada. Entre novamente.');
  if (session.expires_at - 60 < Date.now() / 1000) {
    refreshing ??= raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) })
      .then(setSession)
      .catch((e) => { if (e.status >= 400 && e.status < 500) setSession(null); throw e; })
      .finally(() => { refreshing = null; });
    await refreshing;
  }
  return session!.access_token;
}
async function authed(path: string, init: RequestInit = {}) {
  try {
    return await raw(path, { ...init, token: await token() });
  } catch (e: any) {
    if (e.status === 401) setSession(null);
    throw e;
  }
}

export const auth = {
  async signIn(email: string, password: string) {
    setSession(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }));
  },
  async signUp(email: string, password: string) {
    const r = await raw('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: JSON.stringify({ email, password }) });
    if (r.access_token) setSession(r);
    return !!r.access_token;
  },
  recover: (email: string) => raw('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { method: 'POST', body: JSON.stringify({ email }) }),
  updatePassword: (password: string) => authed('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }),
  async signOut() {
    try { await authed('/auth/v1/logout', { method: 'POST' }); } catch { /* encerra localmente de qualquer forma */ }
    setSession(null);
  },
  /** Links de e-mail (confirmação / redefinição de senha) chegam no fragmento da URL */
  async consumeUrl(): Promise<'recovery' | null> {
    const p = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
    const access_token = p.get('access_token'), refresh_token = p.get('refresh_token');
    if (!access_token || !refresh_token) return null;
    const user = await raw('/auth/v1/user', { token: access_token });
    setSession({ access_token, refresh_token, expires_in: Number(p.get('expires_in') || 3600), user });
    history.replaceState(null, '', location.pathname + '#/');
    return p.get('type') === 'recovery' ? 'recovery' : null;
  },
};

const PAGE = 1000;
export const db = {
  async all(table: string, query = 'order=id'): Promise<any[]> {
    let out: any[] = [];
    for (let from = 0; ; from += PAGE) {
      const rows = await authed(`/rest/v1/${table}?select=*&${query}&limit=${PAGE}&offset=${from}`);
      out = out.concat(rows);
      if (rows.length < PAGE) return out;
    }
  },
  async insert(table: string, row: any): Promise<any> {
    const r = await authed(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=representation' } });
    return r?.[0];
  },
  upsert: (table: string, row: any, onConflict: string) =>
    authed(`/rest/v1/${table}?on_conflict=${onConflict}`, { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'resolution=merge-duplicates' } }),
  update: (table: string, id: string, row: any, col = 'id') =>
    authed(`/rest/v1/${table}?${col}=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(row) }),
  remove: (table: string, id: string, col = 'id') =>
    authed(`/rest/v1/${table}?${col}=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }),
  rpc: (name: string, args: any = {}) => authed(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }),
};
export const callFunction = (name: string, body: any) => authed(`/functions/v1/${name}`, { method: 'POST', body: JSON.stringify(body) });
