import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { db, errorText } from './api';

const TABLES: Record<string, string> = {
  packages: 'order=kind.desc,original_price,id', clients: 'order=name,id', contracts: 'order=id',
  price_history: 'order=changed_at.desc,id', charges: 'order=competence,id', installment_status: 'order=due_date,id',
  adjustments: 'order=created_at,id', payments: 'order=paid_at.desc,id', jobs: 'order=date,id',
  recordings: 'order=date,start_time,id', contents: 'order=planned_date,sort,created_at,id', task_templates: 'order=id',
  tasks: 'order=date,sort,created_at,id', reminders: 'order=time,id', occurrences: 'order=scheduled_for,id',
  notifications: 'order=created_at.desc,id', push_subscriptions: 'order=created_at,id', activity_log: 'order=created_at.desc,id', profiles: 'order=user_id',
};
export type Data = Record<keyof typeof TABLES | string, any[]>;

type Ctx = {
  data: Data; ready: boolean; loadError: string; refresh: () => Promise<void>;
  /** executa uma gravação, atualiza os dados e informa erros; retorna true se deu certo */
  run: (fn: () => Promise<any>, ok?: string) => Promise<boolean>;
  toast: (msg: string, bad?: boolean) => void;
  client: (id?: string | null) => any;
};
const Store = createContext<Ctx>(null as any);
export const useStore = () => useContext(Store);

export function StoreProvider({ children }: { children: any }) {
  const [data, setData] = useState<Data>(() => Object.fromEntries(Object.keys(TABLES).map((t) => [t, []])));
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean; k: number } | null>(null);
  const seq = useRef(0);
  const booted = useRef(false);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      if (!booted.current) {
        await db.rpc('bootstrap', { p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        booted.current = true;
      }
      const names = Object.keys(TABLES);
      const rows = await Promise.all(names.map((t) => db.all(t, TABLES[t])));
      if (mine !== seq.current) return;
      setData(Object.fromEntries(names.map((t, i) => [t, rows[i]])));
      setReady(true);
      setLoadError('');
    } catch (e) {
      setLoadError(errorText(e));
    }
  }, []);

  // sincroniza entre aparelhos: ao voltar para o app e a cada minuto
  useEffect(() => {
    refresh();
    const onShow = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onShow);
    const t = setInterval(onShow, 60000);
    return () => { document.removeEventListener('visibilitychange', onShow); window.removeEventListener('online', onShow); clearInterval(t); };
  }, [refresh]);

  const toast = useCallback((text: string, bad?: boolean) => setMsg({ text, bad, k: Date.now() }), []);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), msg.bad ? 6000 : 2800); return () => clearTimeout(t); } }, [msg]);

  const run = useCallback(async (fn: () => Promise<any>, ok?: string) => {
    try {
      await fn();
      await refresh();
      if (ok) toast(ok);
      return true;
    } catch (e) {
      toast(errorText(e), true);
      refresh();
      return false;
    }
  }, [refresh, toast]);

  const client = (id?: string | null) => data.clients.find((c) => c.id === id);

  return (
    <Store.Provider value={{ data, ready, loadError, refresh, run, toast, client }}>
      {children}
      {msg && <div role="status" className={`fixed left-1/2 z-[60] -translate-x-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 w-max max-w-[92vw] rounded-xl px-4 py-3 text-sm text-white shadow-lg ${msg.bad ? 'bg-bad' : 'bg-ink'}`}>{msg.text}</div>}
    </Store.Provider>
  );
}
