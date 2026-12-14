import { useCallback, useEffect, useRef, useState } from 'react';

/** Carrega dados assíncronos com estados de loading/erro e recarga manual. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn); fnRef.current = fn;
  const seq = useRef(0);

  const reload = useCallback(async (silent = false) => {
    const my = ++seq.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const v = await fnRef.current();
      if (my === seq.current) setData(v);
    } catch (e) {
      if (my === seq.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, deps);

  // Recarrega ao voltar para o app (dados sincronizados entre dispositivos)
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && reload(true);
    const onChange = () => reload(true);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('oryon:data-changed', onChange);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('oryon:data-changed', onChange); };
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Avisa todas as telas abertas que os dados mudaram. */
export const notifyDataChanged = () => window.dispatchEvent(new Event('oryon:data-changed'));
