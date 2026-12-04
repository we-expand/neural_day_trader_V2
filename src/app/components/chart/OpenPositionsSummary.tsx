import React, { useMemo, useState } from 'react';
import type { TradeVisual } from '@/app/types/tradingState';
import { getAssetBySymbol } from '@/app/config/assetDatabase';

/**
 * 2026-12-02 (pedido do Cleber): painel no Gráfico com o TOTAL das operações
 * abertas no momento — todas, não só as do símbolo exibido. Lê o mesmo
 * `activeOrders` que desenha as linhas de posição (fonte única: P&L vem de
 * `currentProfit`, já calculado em useApexLogic.ts; nada é recalculado aqui).
 * Lote = nocional / (lotSize × preço de entrada), mesma conta do AITrader.tsx.
 */
interface Props {
  orders: TradeVisual[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  /** Celular: no fluxo da página, largura total, nunca por cima do gráfico. */
  inline?: boolean;
}

interface Row {
  symbol: string;
  count: number;
  longs: number;
  shorts: number;
  lots: number;
  pnl: number;
}

const usd = (v: number) =>
  `${v >= 0 ? '+' : '-'}$${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function OpenPositionsSummary({ orders, selectedSymbol, onSelectSymbol, inline = false }: Props) {
  const [expanded, setExpanded] = useState(false);

  const { rows, total } = useMemo(() => {
    const bySymbol = new Map<string, Row>();
    const total = { count: 0, longs: 0, shorts: 0, lots: 0, pnl: 0, notional: 0 };
    for (const o of orders) {
      const lotSize = getAssetBySymbol(o.symbol)?.lotSize ?? 1;
      const lots = o.price > 0 ? (o.amount || 0) / (lotSize * o.price) : 0;
      const pnl = o.currentProfit ?? 0;
      const r = bySymbol.get(o.symbol) ?? { symbol: o.symbol, count: 0, longs: 0, shorts: 0, lots: 0, pnl: 0 };
      r.count += 1;
      if (o.side === 'LONG') r.longs += 1; else r.shorts += 1;
      r.lots += lots;
      r.pnl += pnl;
      bySymbol.set(o.symbol, r);
      total.count += 1;
      if (o.side === 'LONG') total.longs += 1; else total.shorts += 1;
      total.lots += lots;
      total.pnl += pnl;
      total.notional += o.amount || 0;
    }
    return { rows: [...bySymbol.values()].sort((a, b) => b.count - a.count), total };
  }, [orders]);

  const pnlColor = (v: number) => (v > 0 ? 'text-emerald-400' : v < 0 ? 'text-red-400' : 'text-slate-300');

  return (
    <div className={inline
      ? 'relative z-[60] shrink-0 select-none border-b border-gray-800 bg-[#0a0a0a] text-[11px] text-slate-300'
      : 'absolute left-2 top-2 z-[55] select-none rounded-md border border-gray-700/80 bg-black/80 text-[11px] text-slate-300 shadow-lg backdrop-blur-sm'}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`flex items-center gap-3 px-2.5 py-1.5 hover:bg-white/5 ${inline ? 'w-full' : ''}`}
        title="Total das operações abertas (todos os ativos)"
      >
        <span className="font-bold tracking-wider text-slate-400">ABERTAS</span>
        <span className="font-bold text-white">{total.count}</span>
        {total.count > 0 && (
          <>
            <span className="text-emerald-400">▲{total.longs}</span>
            <span className="text-red-400">▼{total.shorts}</span>
            <span className="text-slate-400">{total.lots.toFixed(2)} lote</span>
            <span className={`font-bold ${pnlColor(total.pnl)}`}>{usd(total.pnl)}</span>
          </>
        )}
        <span className="text-slate-500">{expanded ? '▴' : '▾'}</span>
      </button>

      {expanded && (
        <div className="border-t border-gray-700/80 px-2.5 py-1.5">
          {rows.length === 0 ? (
            <div className="py-1 text-slate-500">Nenhuma operação aberta.</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-slate-500">
                  <th className="pr-3 text-left font-normal">Ativo</th>
                  <th className="pr-3 text-right font-normal">Qtd</th>
                  <th className="pr-3 text-right font-normal">Lado</th>
                  <th className="pr-3 text-right font-normal">Lote</th>
                  <th className="text-right font-normal">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.symbol}
                    onClick={() => onSelectSymbol(r.symbol)}
                    className={`cursor-pointer hover:bg-white/5 ${r.symbol === selectedSymbol ? 'text-white' : ''}`}
                    title={`Abrir ${r.symbol} no gráfico`}
                  >
                    <td className="pr-3 font-semibold">{r.symbol}</td>
                    <td className="pr-3 text-right">{r.count}</td>
                    <td className="pr-3 text-right">
                      {r.longs > 0 && <span className="text-emerald-400">▲{r.longs} </span>}
                      {r.shorts > 0 && <span className="text-red-400">▼{r.shorts}</span>}
                    </td>
                    <td className="pr-3 text-right">{r.lots.toFixed(2)}</td>
                    <td className={`text-right font-semibold ${pnlColor(r.pnl)}`}>{usd(r.pnl)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-gray-700/80 font-bold">
                  <td className="pr-3 pt-1">Total</td>
                  <td className="pr-3 pt-1 text-right">{total.count}</td>
                  <td className="pr-3 pt-1 text-right" />
                  <td className="pr-3 pt-1 text-right">{total.lots.toFixed(2)}</td>
                  <td className={`pt-1 text-right ${pnlColor(total.pnl)}`}>{usd(total.pnl)}</td>
                </tr>
                <tr className="text-[10px] text-slate-500">
                  <td colSpan={5} className="pt-0.5">
                    Exposição (nocional): ${Math.round(total.notional).toLocaleString('pt-BR')}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
