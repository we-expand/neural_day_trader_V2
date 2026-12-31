import { useEffect, useState } from 'react';
import { isCustomTimeframe, parseCustomTimeframe } from '@/app/utils/customTimeframe';

interface CustomTimeframeInputProps {
  activeTimeframe: string;
  onApply: (tf: string) => void;
}

/**
 * Campo editável de minutagem na barra de timeframe (ex: 15s, 10s, 7m).
 * Aplica com Enter ou OK. Valida antes: mostra o motivo se a entrada for inválida.
 */
export function CustomTimeframeInput({ activeTimeframe, onApply }: CustomTimeframeInputProps) {
  const [draft, setDraft] = useState(isCustomTimeframe(activeTimeframe) ? activeTimeframe : '');
  const [error, setError] = useState<string | null>(null);

  // Quando a minutagem personalizada muda por fora (template, troca de sessão), reflete no campo.
  useEffect(() => {
    if (isCustomTimeframe(activeTimeframe)) setDraft(activeTimeframe);
  }, [activeTimeframe]);

  const apply = () => {
    if (!draft.trim()) return;
    const parsed = parseCustomTimeframe(draft);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setDraft(parsed.ok.tf);
    onApply(parsed.ok.tf);
  };

  const isActive = isCustomTimeframe(activeTimeframe) && activeTimeframe === draft;

  return (
    <div className="flex items-center gap-1 ml-1" title="Minutagem personalizada: digite 15s, 10s, 7m... e Enter">
      <input
        value={draft}
        onChange={(e) => { setDraft(e.target.value); setError(null); }}
        onKeyDown={(e) => { if (e.key === 'Enter') apply(); }}
        placeholder="ex: 15s"
        maxLength={5}
        aria-label="Minutagem personalizada"
        className={`w-16 px-2 py-1 text-xs font-bold rounded bg-black border text-center outline-none ${
          error
            ? 'border-red-500 text-red-400'
            : isActive
              ? 'border-blue-500 text-blue-400 shadow-lg shadow-blue-500/20'
              : 'border-gray-700 text-gray-400 focus:border-gray-500'
        }`}
      />
      <button
        type="button"
        onClick={apply}
        className="px-2 py-1 text-xs font-bold rounded text-gray-400 hover:text-white hover:bg-gray-800 border border-gray-700"
      >
        OK
      </button>
      {error && <span className="text-[10px] text-red-400 whitespace-nowrap">{error}</span>}
    </div>
  );
}
