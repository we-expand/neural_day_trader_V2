import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/app/contexts/AuthContext';

/**
 * Modo de execução DA SESSÃO da IA (ai_sessions.execution_mode): DEMO ou REAL.
 *
 * É a fonte da verdade do motor: uma sessão só envia ordem real se estiver em
 * REAL. Conta conectada na corretora NÃO muda o modo sozinha. Trocar para REAL
 * exige confirmação explícita, porque as ordens passam a usar dinheiro de verdade.
 */

type SessionMode = 'DEMO' | 'LIVE';

interface ActiveSession {
  id: string;
  execution_mode: SessionMode | null;
}

const STRATEGY = 'LLM_ACTIVE_BRAIN_MT5';

export function SessionModeSwitch() {
  const { user } = useAuth() as any;
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [ack, setAck] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    const { data, error } = await supabase
      .from('ai_sessions')
      .select('id, execution_mode')
      .eq('user_id', user.id)
      .eq('strategy_name', STRATEGY)
      .in('status', ['RUNNING', 'STOPPED'])
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      // Coluna ausente (migração 20261209 ainda não rodada) cai aqui -- aparece como erro, nunca vira REAL.
      setLoadError(error.message);
      return;
    }
    setLoadError(null);
    setSession(data ? (data as ActiveSession) : null);
  }, [user?.id]);

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);

  const current: SessionMode = session?.execution_mode === 'LIVE' ? 'LIVE' : 'DEMO';

  const apply = async (target: SessionMode) => {
    if (!session?.id) return;
    setSaving(true);
    setSaveError(null);
    const { error } = await supabase
      .from('ai_sessions')
      .update({ execution_mode: target })
      .eq('id', session.id);
    setSaving(false);
    if (error) {
      setSaveError(`Não foi possível trocar o modo: ${error.message}`);
      return;
    }
    setConfirming(false);
    setAck(false);
    await load();
  };

  const isLive = current === 'LIVE';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Modo da sessão</span>
        <span
          className={`px-2.5 py-1 rounded-md text-xs font-black tracking-wider border ${
            isLive ? 'bg-red-600/20 border-red-500 text-red-300' : 'bg-emerald-600/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          {isLive ? 'REAL (dinheiro de verdade)' : 'DEMO'}
        </span>
        {!session ? (
          <span className="text-xs text-slate-500">sem sessão ativa</span>
        ) : isLive ? (
          <button
            onClick={() => apply('DEMO')}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg border border-emerald-500/50 text-emerald-300 text-xs font-bold uppercase hover:bg-emerald-600/10 disabled:opacity-50"
          >
            Voltar para DEMO
          </button>
        ) : (
          <button
            onClick={() => { setConfirming(true); setAck(false); }}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg border border-red-500/60 text-red-300 text-xs font-bold uppercase hover:bg-red-600/10 disabled:opacity-50"
          >
            Operar com dinheiro real
          </button>
        )}
      </div>

      {loadError && (
        <p className="text-xs text-amber-300">Não foi possível ler o modo da sessão: {loadError}</p>
      )}
      {saveError && <p className="text-xs text-red-300">{saveError}</p>}

      {confirming && (
        <div className="rounded-lg border border-red-500/60 bg-red-950/40 p-4 flex flex-col gap-3">
          <div className="flex items-start gap-2 text-red-200">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm">
              Com o modo REAL, a IA envia ordens para a sua corretora e elas usam dinheiro de verdade.
              Você pode perder o capital. Ela só fará isso se a conta real estiver conectada e a execução real estiver ligada no servidor.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-red-100 cursor-pointer">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            Entendo que as ordens usam dinheiro real e que posso perder capital.
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => apply('LIVE')}
              disabled={!ack || saving}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold uppercase disabled:opacity-40"
            >
              {saving ? 'Trocando...' : 'Confirmar modo REAL'}
            </button>
            <button
              onClick={() => { setConfirming(false); setAck(false); }}
              className="px-3 py-1.5 rounded-lg border border-white/20 text-slate-200 text-xs font-bold uppercase"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionModeSwitch;
