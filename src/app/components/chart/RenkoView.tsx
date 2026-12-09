import { useEffect, useRef, useState } from 'react';
import { init, dispose } from 'klinecharts';
import { X } from 'lucide-react';
import { atrBoxSize, buildRenko, type RenkoSource } from './renko';

interface Props {
  symbol: string;
  timeframe: string;
  /** Candles reais do gráfico principal (a mesma fonte, sem busca nova). */
  getCandles: () => RenkoSource[];
  getPrecision: (price: number) => number;
  onClose: () => void;
}

const boxKey = (symbol: string) => `neural_renko_box_${symbol}`;

/** Gráfico Renko por cima do principal. Só leitura: não mostra ordens nem desenhos. */
export function RenkoView({ symbol, timeframe, getCandles, getPrecision, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);
  const [manual, setManual] = useState('');
  const [info, setInfo] = useState<{ box: number; bricks: number } | null>(null);

  useEffect(() => {
    setManual(localStorage.getItem(boxKey(symbol)) || '');
  }, [symbol]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = init(el);
    chartRef.current = chart;
    chart?.setStyles({
      grid: { horizontal: { color: '#1f2937' }, vertical: { show: false } },
      candle: {
        type: 'candle_solid',
        bar: {
          upColor: '#22c55e', downColor: '#ef4444',
          upBorderColor: '#22c55e', downBorderColor: '#ef4444',
          upWickColor: '#22c55e', downWickColor: '#ef4444',
        },
        tooltip: { showRule: 'follow_cross' },
      },
    } as any);
    return () => { dispose(el); chartRef.current = null; };
  }, []);

  useEffect(() => {
    let signature = '';
    const draw = () => {
      const chart = chartRef.current;
      const candles = getCandles();
      if (!chart) return;
      const price = candles.length ? candles[candles.length - 1].close : 0;
      const precision = getPrecision(price);
      const typed = Number(manual.replace(',', '.'));
      // automático: ATR(14) dos candles FECHADOS, pra o bloco não mudar a cada tick
      const box = typed > 0 ? typed : Number(atrBoxSize(candles.slice(0, -1)).toFixed(precision));
      const bricks = buildRenko(candles, box);
      const last = bricks[bricks.length - 1];
      const next = `${symbol}|${timeframe}|${box}|${bricks.length}|${last?.close}|${candles[0]?.timestamp}`;
      if (next === signature) return;
      signature = next;
      chart.setPriceVolumePrecision(precision, 0);
      chart.applyNewData(bricks);
      setInfo({ box, bricks: bricks.length });
    };
    draw();
    const id = setInterval(draw, 1500);
    return () => clearInterval(id);
  }, [symbol, timeframe, manual, getCandles, getPrecision]);

  const changeBox = (value: string) => {
    setManual(value);
    if (value) localStorage.setItem(boxKey(symbol), value);
    else localStorage.removeItem(boxKey(symbol));
  };

  return (
    <div className="absolute inset-0 z-[230] flex flex-col bg-black">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-800 px-3 py-2 text-xs text-gray-400">
        <span className="font-bold text-white">Renko · {symbol} · {timeframe}</span>
        <label className="flex items-center gap-2">
          Tamanho do bloco
          <input
            value={manual}
            onChange={(e) => changeBox(e.target.value)}
            inputMode="decimal"
            placeholder="automático"
            className="w-28 rounded border border-gray-700 bg-black px-2 py-1 text-white"
          />
        </label>
        {info && <span>bloco {info.box} · {info.bricks} blocos</span>}
        <button type="button" onClick={onClose} className="ml-auto flex items-center gap-1 rounded border border-gray-700 px-2 py-1 hover:text-white">
          <X className="h-3.5 w-3.5" /> Fechar
        </button>
      </div>
      <div className="relative flex-1">
        <div ref={containerRef} className="absolute inset-0" />
        {info && info.bricks === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-gray-400">
            Sem blocos ainda: aguardando candles ou bloco grande demais.
          </div>
        )}
      </div>
    </div>
  );
}
