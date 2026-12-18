# Sessão 2026-12-01 — Relay sem ticks: causa, patch e medição

Pedido: investigar por que o canal de preço em tempo real (`turbo-main-channel`, evento `price-update`) não entregava ticks ao navegador (gráfico dependia do polling MetaAPI, 1–4s).

## Diagnóstico (nada alterado nesta fase)
Medição assinando o canal como o navegador (só leitura): canal OK (SUBSCRIBED), mas em 120s só 148 ticks de 7 símbolos (GER40, UK100, FRA40, GBPUSD, DOGEUSD, ADAUSD, AVAXUSD). 28 símbolos da cesta sem tick, incl. BTCUSD, EURUSD, XAUUSD, NAS100, SPX500. Idade mediana dos ticks: 0,5–17s.

Causas:
1. **BTCUSD (Binance):** socket ws preso ao IP 192.168.0.4, que o Mac não tinha mais (hoje 192.168.15.5). Conexão meio-aberta; sem ping/timeout, o `close` nunca vinha.
2. **Demais símbolos (MetaAPI):** `subscribeToMarketData` rodava só na partida. Processo vivo desde 13/11 sem reiniciar; log com "Failed to subscribe… not connected to broker yet", "timed out waiting for connection status" e reconexões; sobraram 7 de 35 assinados. Sem reassinatura.
3. **Ambiente:** relay roda no Mac via launchd, com sleep (clamshell 13:05, sleeps de manutenção) e troca de rede (3 IPs locais, ~65 sockets zumbis). "fetch failed" em `live_account_state` = mesma causa. `relay.log` com 143 MB, sem rotação.

## Autorização
A 1ª autorização veio por mensagem de outra sessão e foi recusada (só vale o usuário nesta conversa). O usuário respondeu aqui "Reiniciar e corrigir".

## Patch (`streaming-relay/src/index.ts`, +39 linhas)
- Binance: sem mensagem por 15s → `ws.terminate()` e reconexão.
- MetaAPI: reassina os 35 símbolos a cada 3 min; sem tick há 90s reassina na hora.
- Watchdog: 10 min sem nenhum tick MetaAPI → `process.exit(1)` (launchd religa, ThrottleInterval 15s).
- Log antigo compactado em `streaming-relay/relay.log.antes-0112.gz`; serviço reiniciado com `launchctl kickstart -k` (novo PID 78269) e `dist/` reconstruído. Typecheck e build limpos.

## Medição após o reinício
| | Antes | Depois |
|---|---|---|
| Símbolos com tick | 7/35 | 35/35 |
| BTCUSD | 0 | 120 ticks em 120s (~1/s) |
| MetaAPI, 60s | — | 156 ticks, todos os 35 símbolos |

## Commit
`e928a12f0` na branch `feat/grafico-mobile-limpo` (só `streaming-relay/src/index.ts`). Sem push.

## Não provado / pendente
- Ritmo dos símbolos MetaAPI ~5 ticks/min cada, bem abaixo de feed contínuo; log ainda mostra "Failed to subscribe… not connected to broker yet" em duas contas.
- Estabilidade por horas não verificada. Causa de fundo: relay num Mac que dorme e troca de rede; o watchdog reduz o dano, não elimina. Alternativa estrutural: hospedar fora do Mac (Fly.io, exige cartão).
- Para o gráfico, só BTCUSD está comprovadamente em push contínuo; os demais mantêm o polling como reserva.
- Notas da investigação: pasta de notas da sessão, `relay-ticks-diagnostico-2026-12-01.md`.
