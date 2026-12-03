# Sessão 2026-11-05 — Gráfico do SPX500: cache velho, refresh que não terminava, cronômetro parado, VIX zerado e variação do dia de ontem

> Todos os fixes abaixo já estão **commitados** (`2aa4dc74a`, `8b867802c`, `63b0f484b`, `a5d7a6e95`, `cc1bbff89`, `11aed3ec9`).
> **Pendente do Cleber:** `supabase functions deploy server` (as correções de `mt5-prices` só valem depois do deploy; `git push` não basta).
> Nada foi testado no navegador (dev local exige login) — só `tsc`/`deno check` (mesma contagem de erros antigos, nenhum novo) e consulta a logs/banco.

## Sintomas relatados, em ordem

1. "O sinal do gráfico do S&P 500 está vindo errado" (preço 7.609, −0,26%, velas de 27/10 coladas na ponta).
2. "O gráfico fica pensando e não carrega nada."
3. "O backup em Nova York está funcionando perfeitamente. Faz ele funcionar."
4. "A formação dos candles em relação ao preço está errada" (conferido: dado batia com o banco).
5. "O cronômetro está parado."
6. "Por que o nosso VIX está zerado?"
7. "O gráfico do S&P 500 não está aparecendo."
8. "US2000 atualizou do zero% e a nossa plataforma não" / "ainda está com o percentual de ontem."

## Causas reais e correções

### 1. Cache de velas velho vencia a corrida da 1ª pintura
`ohlcv_data` do SPX500 15m parou de ser gravado em 27/10 19:45Z, mas `fetchCandlesCacheOnly` o devolvia como "dado do cache" e o gráfico pintava velas de 9 dias atrás com as barras ao vivo coladas na ponta.
- Fix (`market-service.ts`): cache só serve se estiver em dia.

### 2. Efeito colateral do fix acima: gráfico em branco na pausa diária
Às 22:41Z (pausa diária do CFD) a última vela de 15m era de 21:45Z (56 min). O limite de "3 barras" (45 min) — meu filtro novo **e** uma checagem que já existia na busca ao vivo — descartava tudo.
- Fix (`market-service.ts`, nos dois pontos): mercado aberto tolera `max(3 barras, 2h)`; mercado fechado tolera 4 dias; cache de semanas atrás continua barrado (`isMarketOpen` de `utils/marketHours`).

### 3. Auto-refresh de 30s nunca terminava → cronômetro e velas paradas
O refresh pedia a janela inteira (~2.000 velas, 2 páginas na MetaAPI = 26–119 s medidos em log) e o fetch do cliente aborta aos 30 s; a âncora do cronômetro (`lastRealCandleTimestampRef`) nunca avançava.
- Fix (`ChartView.tsx`): depois da 1ª carga, refresh pede só ~60 velas (`isLightRefresh`) e emenda no histórico já carregado.
- Fix 2 (`ChartView.tsx`): o cronômetro não trava mais em 00:00 quando o servidor não traz a vela nova — segue a grade fixa (`elapsed % interval`) e reancora quando o fetch real voltar.

### 4. "Backup em Nova York" — já funcionava, sem mudança de código
Logs (`[METAAPI] 🌍 Regiões…` / `🔻 Região "london" falhou … promovendo "backup-new-york"`) mostram o failover de região (`metaApiFetchWithFailover`, 2026-09-16) promovendo `backup-new-york` às 14:52:53Z e as velas 15m/1h voltando em seguida. Antes disso, **as duas regiões** estavam `DISCONNECTED` (queda da conta MetaAPI, não de uma região). Às 22:40Z ambas estavam `CONNECTED`.

### 5. Preço/formação de velas "errados" — não eram
Conferido contra `ohlcv_data`: a vela das 14:30Z (abertura de NY) caiu 7.684 → 7.598 (volume ~3×) e a vela em formação abriu em 7.561. Gráfico e banco concordavam. **Não confirmado contra o MT5 do Cleber** (ele não respondeu com o valor do MT5). Se divergir, a suspeita seria pico falso do feed gravado no cache.

### 6. VIX zerado (`VIXWidgetEnhanced.tsx`)
VIX só vem da corretora (MetaAPI; sem fallback Yahoo, por regra — `RealMarketDataService.ts`). Com a MetaAPI fora (504), `price` vinha nulo e o widget fazia `?? 0`, mostrando 0,00 e gravando zero no histórico. `ohlcv_data` nunca teve VIX.
- Fix: sem cotação real não atualiza, não grava histórico, não dispara alerta; mostra "—" ou o último valor real com aviso âmbar.

### 7. Variação do dia presa no percentual de ontem
Duas causas somadas:
- **Servidor** (`supabase/functions/server/index.ts`, `/mt5-prices`): na virada do dia (~23:00Z) a busca do candle D1 de referência falhava para todos os CFDs (`candles HTTP falhou, change ficará 0` — US2000, SPX500, US30, NAS100, XAUUSD…) porque a espera pela vaga do semáforo de dado histórico era de só 1,2 s. Fix: 5 s + log do motivo (sem vaga em 5 s / HTTP status).
- **Cliente** (`ChartView.tsx`, `getPreviousSessionClose`): o plano B usava "close da última vela antes de 00:00 UTC de hoje"; CFDs de índice viram o dia ~23:00Z, então a referência era o fechamento de ontem. Fix: referência = close da última vela antes da **pausa de sessão mais recente** (buraco > 3× o passo normal nas últimas 36 h); sem pausa (cripto 24/7) mantém a regra de 00:00 UTC.

## Pendências / observações

- **Deploy da Edge Function** `server` (comando abaixo) — sem ele, o Dashboard/rodapé continuam com variação 0% na virada do dia.
- O plano B da variação só vale no **Gráfico**; Dashboard e rodapé dependem da variação que o servidor devolve.
- Não confirmado ao vivo: cronômetro voltando a contar, vela de 15:00 nascendo, widget do VIX com "—", `%` do US2000 pós-virada. Se algum persistir, abrir o console (F12) e procurar `[MarketService]` / `Auto-refreshing` / `candles HTTP`.
- Observação de dado: às 23:02Z o SPX500 cotava 7.344 (hoje cedo 7.562, ~−3%). Não verificado contra o MT5.
- A causa raiz das quedas da conta MetaAPI continua desconhecida (mesma instabilidade recorrente já catalogada); estes fixes só evitam gráfico em branco/parado enquanto ela oscila.
- Alerta de processo: as 6 correções foram commitadas pelo Cleber (regra fixa: Claude não faz commit/push).

```bash
supabase functions deploy server
```
