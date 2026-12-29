import { getBrokerSymbol, isCryptoCfdAvailable } from '../config/brokerRegistry';

/**
 * 2026-12-29 (Cleber: "preço dessincronizado do MetaTrader"): o preço vinha da corretora e as velas da Binance.
 * As duas diferem ~US$ 25 no BTCUSD, então máxima, mínima, indicadores e variação não batiam com o MT5.
 * Regra única: vela e preço saem da MESMA fonte.
 */
let preferBroker = false;

export function setBrokerPriceMode(value: boolean): void {
  preferBroker = value;
}

/** O preço ao vivo deste ativo de cripto vem da corretora? BTCUSD só com conta real conectada; os demais CFDs, sempre. */
export function cryptoUsesBroker(symbol: string, broker: boolean = preferBroker): boolean {
  const unified = symbol.toUpperCase().replace('/', '').replace(/USDT$/, 'USD');
  return isCryptoCfdAvailable(unified, 'infinox') && (unified !== 'BTCUSD' || broker);
}

/** Nome do contrato na corretora (ex.: DOGEUSD -> DOGUSD). */
export function cryptoBrokerSymbol(symbol: string): string {
  return getBrokerSymbol(symbol.toUpperCase().replace('/', '').replace(/USDT$/, 'USD'), 'infinox');
}
