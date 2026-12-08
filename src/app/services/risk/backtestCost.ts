/**
 * Custo ida+volta do backtest, em fração do notional.
 *
 * Com spread medido (mediana de 7 dias da corretora): spread uma vez + folga de
 * derrapagem do mesmo tamanho (meio spread por perna, provisão, não medida) +
 * comissão publicada. Sem amostra do ativo: tabela estática de CostModel.
 */
import { estimateCostPercent, publishedCommissionRoundTripPct, type AssetClass } from '../../../../research/CostModel.ts';
import { getMeasuredSpread } from '../../../../research/MeasuredSpreads.ts';

// Valor do ponto por lote diferente de US$1 em índice (histórico de deals da corretora, 19/10).
const INDEX_POINT_USD: Record<string, number> = { SPX500: 10 };

export function backtestRoundTripCost(symbol: string, assetClass: AssetClass, priceLevel: number, pointValue: number) {
  const measured = getMeasuredSpread(symbol);
  if (!measured) {
    return { fraction: estimateCostPercent(assetClass, priceLevel, pointValue) * 2, measured: false };
  }
  const notionalPrice = priceLevel * (INDEX_POINT_USD[symbol.toUpperCase()] ?? 1);
  const commissionPct = publishedCommissionRoundTripPct(symbol, assetClass, assetClass === 'INDEX' ? notionalPrice : priceLevel);
  return { fraction: (2 * measured.medianPct + commissionPct) / 100, measured: true };
}
