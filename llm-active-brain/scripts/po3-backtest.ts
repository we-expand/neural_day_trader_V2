// PO3 mecanico em BTC/ETH 1H, sem olhar o futuro (cofre de 6 meses fechado). Entrada apos o retorno a faixa.
import { loadHourly, runBacktest, report, type Strategy } from "./lib/harness.js";
import { powerOfThree, dailyBias } from "../src/lessonContext.js";

const strategy = (useBias: boolean): Strategy => (c) => (i) => {
  const hist = c.slice(Math.max(0, i - 72), i);
  const now = powerOfThree(hist);
  if (now?.fase !== "MANIPULACAO_COM_RETORNO") return null;
  if (powerOfThree(hist.slice(0, -1))?.fase === "MANIPULACAO_COM_RETORNO") return null; // so na 1a vela do retorno
  const buy = now.ladoDoPO3 === "COMPRA";
  if (useBias && dailyBias([...hist], c[i - 1]!.timestamp + 3600_000)?.vies !== now.ladoDoPO3) return null;
  const entry = c[i - 1]!.close;
  const stop = now.extremoManipulacao!;
  const risk = buy ? entry - stop : stop - entry;
  if (!(risk > 0)) return null;
  return { side: buy ? "LONG" : "SHORT", entry: { type: "market" }, stop, target: entry + (buy ? 3 : -3) * risk, maxBars: 24, tag: now.varreuDiaAnterior ? "varreu dia anterior" : "so a faixa" };
};

for (const symbol of ["BTCUSDT", "ETHUSDT"]) {
  const series = await loadHourly(symbol);
  for (const useBias of [false, true]) {
    const name = `po3${useBias ? " com vies diario" : ""}`;
    const trades = runBacktest(series, strategy(useBias), { name, costPct: 0.08, warmup: 100, period: "pesquisa" });
    report(`${symbol} ${name} (custo 0,08%)`, trades);
    report(`${symbol} ${name} (todas)`, trades.map((t) => ({ ...t, tag: "todas" })));
  }
}
