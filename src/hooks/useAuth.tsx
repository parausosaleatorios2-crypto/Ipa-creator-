import { getLang, hasSavedLang, setLang, type Lang } from '@/lib/i18n';
import { getCurrency, hasSavedCurrency, setCurrency, type Currency } from '@/lib/currency';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isConfigured } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface AuthCtx { session: Session | null; profile: Profile | null; loading: boolean; refreshProfile: () => Promise<void>; signOut: () => Promise<void> }
const Ctx = createContext<AuthCtx>({ session: null, profile: null, loading: true, refreshProfile: async () => {}, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

async function ensureRecurringCharges() {
  // As cobranças também são geradas pelo cron no servidor; aqui garantimos
  // o mês atual (e o próximo, a partir do dia 20) mesmo sem o cron.
  const now = new Date();
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  await supabase.rpc('generate_invoices', { p_month: ym(now) });
  if (now.getDate() >= 20) await supabase.rpc('generate_invoices', { p_month: ym(new Date(now.getFullYear(), now.getMonth() + 1, 1)) });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (s: Session | null) => {
    if (!s) { setProfile(null); return; }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    setProfile(data as Profile | null);
    // Aparelho novo (ou após limpar dados): adota o idioma e a moeda salvos na conta
    const p = data as (Profile & { language?: Lang; currency?: Currency }) | null;
    if (p?.language && !hasSavedLang() && p.language !== getLang()) setLang(p.language);
    else if (p?.currency && !hasSavedCurrency() && p.currency !== getCurrency()) setCurrency(p.currency);
  };

  useEffect(() => {
    if (!isConfigured) { setLoading(false); return; }
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
      if (data.session) ensureRecurringCharges().catch(() => {});
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // chamadas ao Supabase fora do callback (evita travamento conhecido do supabase-js)
      setTimeout(() => {
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') { loadProfile(s); if (event === 'SIGNED_IN') ensureRecurringCharges().catch(() => {}); }
        if (event === 'SIGNED_OUT') setProfile(null);
      }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <Ctx.Provider value={{
      session, profile, loading,
      refreshProfile: () => loadProfile(session),
      signOut: async () => { await supabase.auth.signOut(); },
    }}>
      {children}
    </Ctx.Provider>
  );
}
