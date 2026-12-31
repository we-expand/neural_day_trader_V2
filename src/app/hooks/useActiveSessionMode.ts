import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/app/contexts/AuthContext';

/**
 * Modo de execução da SESSÃO ativa da IA (ai_sessions.execution_mode).
 * Fonte da verdade do motor: REAL só se a sessão estiver LIVE. Conta conectada
 * na corretora não muda isso. Mesma consulta do seletor do AI Trader.
 */
export type ActiveSessionMode = 'DEMO' | 'REAL' | 'NONE' | 'ERROR';

const STRATEGY = 'LLM_ACTIVE_BRAIN_MT5';

export function useActiveSessionMode(intervalMs = 10000): { mode: ActiveSessionMode; error: string | null } {
  const { user } = useAuth() as any;
  const userId: string | undefined = user?.id;
  const [mode, setMode] = useState<ActiveSessionMode>('NONE');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = async () => {
      const { data, error: err } = await supabase
        .from('ai_sessions')
        .select('id, execution_mode')
        .eq('user_id', userId)
        .eq('strategy_name', STRATEGY)
        .in('status', ['RUNNING', 'STOPPED'])
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (err) {
        setError(err.message);
        setMode('ERROR');
        return;
      }
      setError(null);
      if (!data) setMode('NONE');
      else setMode((data as any).execution_mode === 'LIVE' ? 'REAL' : 'DEMO');
    };
    load();
    const id = setInterval(load, intervalMs);
    return () => { cancelled = true; clearInterval(id); };
  }, [userId, intervalMs]);

  return { mode, error };
}
