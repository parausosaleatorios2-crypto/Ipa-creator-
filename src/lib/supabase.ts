import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anon && !url.includes('SEU-PROJETO'));

// Apenas a chave pública (anon) fica no frontend. A segurança é garantida
// pelo Row Level Security no banco. A service_role NUNCA vai para o app.
export const supabase = createClient(url || 'https://invalid.supabase.co', anon || 'invalid', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

/** Página pública (GitHub Pages) onde o usuário cria a nova senha pelo link do e-mail. */
export const RESET_URL = 'https://parausosaleatorios2-crypto.github.io/Ipa-creator-/redefinir-senha/';

/** Lança o erro do Supabase em português amigável. */
export function must<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(translateError(res.error.message, res.error.code));
  return res.data;
}

export function translateError(msg: string, code?: string): string {
  if (code === '23505') return 'Registro duplicado — já existe um item igual.';
  if (code === '23503') return 'Item relacionado não encontrado.';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar.';
  if (/Password should be/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/User already registered/i.test(msg)) return 'Este e-mail já está cadastrado.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sem conexão com o servidor. Verifique sua internet.';
  return msg;
}
