import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

// Mostra se a leitura da conta real (MetaAPI → relay → live_account_state) está viva.
// Sem leitura recente, a plataforma bloqueia ordens (fail-closed) — o trader precisa ver isso antes de enviar.
const FRESH_MS = 90_000;

export function BrokerLinkBadge() {
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { data } = await supabase
          .from('live_account_state')
          .select('updated_at')
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        setUpdatedAt(data?.updated_at ? new Date(data.updated_at).getTime() : null);
      } catch {
        // falha transitória: mantém o último estado conhecido
      }
    };
    void load();
    const poll = setInterval(load, 10_000);
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, []);

  if (updatedAt === null) return null;
  const ageSec = Math.max(0, Math.round((now - updatedAt) / 1000));
  const fresh = now - updatedAt < FRESH_MS;

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1.5 text-[11px] border-b border-white/10 ${fresh ? 'text-emerald-400' : 'text-amber-400'}`}
      data-testid="broker-link-badge"
      title={fresh ? 'Leitura da corretora em dia' : 'Sem leitura recente da corretora: ordens ficam bloqueadas até reconectar'}
    >
      <span className={`inline-block h-2 w-2 rounded-full ${fresh ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {fresh
        ? `Corretora conectada · leitura há ${ageSec}s`
        : `Sem leitura da corretora há ${ageSec}s · ordens bloqueadas até reconectar`}
    </div>
  );
}
