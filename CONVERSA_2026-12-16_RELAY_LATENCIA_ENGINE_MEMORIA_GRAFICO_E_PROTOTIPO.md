# Conversa 16/12/2026 — latência do relay, conta MetaAPI, memória, gráfico e protótipo

Registro resumido da sessão. Horários em BRT (UTC−3), salvo onde indicado.

## 1. Latência MetaTrader → plataforma

- Baseline anterior: mediana 540 ms, p90 1,9 s. Causa suspeita: intervalo padrão de 2,5 s da assinatura de quotes.
- Commit `344a5970e` (já no `dev`): relay com cotação por tick, BTC via Binance `trade`+`bookTicker`, log de latência a cada 60 s.
- Teste com intervalo 0: a perna MetaAPI piorou. O relay voltou ao intervalo padrão (`RELAY_QUOTE_INTERVAL_MS=-1` em `streaming-relay/.env`).
- Probe de 60 s (`node streaming-relay/scripts/latency-probe.cjs 60000`):
  - corretora → relay: mediana ~1,0 s, p90 6,4 s, cauda de até 44 s (UK100).
  - relay → plataforma: mediana 13 ms.
  - Gráfico: além disso, atualizava o preço por REST a cada 2 s.
- Conclusão: quase zero não é alcançável pela MetaAPI na nuvem. A alternativa é a leitura direta do terminal MT5, que exige Windows (máquina ou VM). Pergunta sem resposta até o fim da sessão.
- Região: Londres e Nova York têm tempo de conexão parecido (~230–250 ms), então trocar de região não resolve.

## 2. Gate de drawdown e o toast

- `peakEquity` reancorado de 142,99 para 64,48 em `kv_store_1dbacac6` (chave `risk-config:aeb3ec15-…`). Autorizado pelo Cleber.
- Regra registrada na memória: a cada aporte confirmado, reancorar só o `peakEquity`. "Zerar" = só o pico.
- Toast "Ordem recusada pela corretora" corrigido para "Ordem bloqueada pelo gate de risco da plataforma" também quando o erro começa com "Validação de risco". Commit `aa4159a1b`.

## 3. Conta real e a ordem que não executou

- Saldo caiu de US$ 51,99 (início do dia) para US$ 0,39, equity US$ 0,45. Perda de 99,25% contra limite de 5%. O gate estava correto.
- Logs do `/broker/execute` (UTC):
  - 20:49:38 (17:49 BRT): HTTP 400, bloqueio do gate. É a ordem da captura de tela.
  - 20:51:30 (17:51 BRT): HTTP 502. Leitura de saldo na MetaAPI falhou, então o gate bloqueou por segurança (fail-closed). Nenhuma ordem chegou ao MetaTrader.
- MetaAPI (`bb99f865-96fb-4573-98a7-1f32895f84f7`): `DISCONNECTED` em Londres e na réplica por volta de 20:51 UTC. Leituras davam 504.
- Redeploy: o Cleber disse que não precisava. O comando em segundo plano foi interrompido. **Não é possível confirmar se o POST de redeploy chegou a sair.**
- Estado às 21:16 UTC: `CONNECTED` nas duas regiões; leitura de saldo em 0,76 s. A conta se reconectou sozinha.

## 4. Memória e o motor

- Máquina com 16 GB. Consumo maior: `llama-server` do Ollama, ~1,1 GB no início e ~4,3 GB depois de recarregar o modelo `qwen35-trading-48k` (contexto de 48k).
- O motor (`llm-active-brain`, `LLM_PROVIDER=ollama`) chamava o modelo a cada ciclo, mesmo com a IA desligada pelo usuário. Parar o `llama-server` sozinho não adiantava: era recarregado.
- Parei, a pedido do Cleber: `watchdog.sh` (pid 30904), `caffeinate`, motor (`tsx src/index.ts`) e `llama-server`. Não voltou a subir.
- Continuam rodando: `ollama serve` (pid 97068) e o daemon do Jarvis (`/Users/clebercouto/Projects/we-expand/Jarvis`, pid 48524). Não foram mexidos.
- Apaguei `llm-active-brain/llm-brain.pid`, a trava de instância única. É recriado quando o motor sobe.
- Para religar: só com aprovação do Cleber, pelo `watchdog.sh` ou `./restart.sh`, depois que as mudanças de conexão estiverem prontas.

## 5. Conexão e carga na conta compartilhada

- Achado: o frontend caía para REST a cada 3 s quando `live_account_state` ficava velho (relay fora ou conta desconectada). Esse REST martelava a conta MetaAPI compartilhada. Foi o que gerou a rajada de `/broker/execute` a cada ~5 s em 20:45–20:51 UTC.
- Mudança (commit `a3075cca7`, enviado ao `dev`):
  - `TradingContext.tsx`: fallback REST com backoff, 15 s subindo até 60 s em erro.
  - `BrokerLinkBadge.tsx` (novo): selo na boleta LIVE mostrando se a leitura da corretora está em dia.

## 6. Gráfico em tempo real e 15 s

- Antes: o relay assinava só a cesta do motor. Símbolos fora dela (como US2000) ficavam só com polling REST de 2 s.
- Agora (`a3075cca7`):
  - `RealMarketDataService.ts`: `requestRealtimeWatch(symbol)` envia `watch-symbol` pelo canal `turbo-main-channel`.
  - `streaming-relay/src/index.ts`: assina sob demanda o símbolo pedido, com limite de 15 extras. O relay foi reiniciado e está no ar.
  - `ChartView.tsx`: prefere o push. A leitura REST atrasada não sobrescreve o preço enquanto o push estiver fresco (3 s).
- Teste: US2000 pelo push, 15 ticks em 60 s; o primeiro chegou em 547 ms. O relay registrou avisos "subscriptions for symbol US2000 were downgraded" da MetaAPI. Vale observar.
- 15 s em ativos de corretora: a corretora só tem histórico de 1 minuto. O código antes devolvia vazio e a mensagem dizia "instabilidade temporária", o que estava errado. Agora `secondCandleSampler.ts` monta as velas de 15 s a partir de amostras de 2 s da plataforma. Não é tick real e não tem histórico anterior à abertura do gráfico. **Ainda não verificado na tela.**

## 7. Visual do gráfico

- Commit `4e3f54f67` (enviado ao `dev`): cabeçalho de preço de 80 px para 44 px (símbolo, preço e variação menores), boleta de 300 px para 232 px, preços SELL/BUY em `text-sm`.
- Mensagem do commit saiu com `\n` literal e sem a linha de coautoria, porque o comando aprovado estava assim. Não foi corrigido.
- O Cleber pediu uma remodelação severa, com menos informação, mais limpa e aproveitando o espaço. Protótipo estático criado em `design-mockups/grafico-compacto.html` (não commitado): gráfico ocupando quase tudo, coluna lateral de 204 px, zonas de stop/alvo, profundidade de fila, crosshair, medidor de drawdown, mini-gráfico e atalhos de teclado. Dados de exemplo. Não verificado no navegador.

## 8. Vídeo enviado pelo Cleber

- `/Users/clebercouto/Downloads/WhatsApp Video 2026-12-16 at 18.56.17.mp4`, 19 s, sem fala nem legenda.
- Analisado com o skill `watch`, motor local, detalhe `balanced`, sem transcrição (o Cleber não respondeu a essa pergunta; escolhi `--backend none`).
- O vídeo mostra uma tela do próprio app filmada com celular: boleta de US2000, lista de posições com "Sem stop/Sem alvo/Fechar" e o cabeçalho "ABERTAS". Sem pergunta explícita sobre o que apontar.

## 9. Pendências

1. Decidir o caminho de latência: o Cleber tem uma máquina Windows ou VM para rodar o MT5 com um bridge local? Sem isso, o piso é o da MetaAPI (~1 s de mediana).
2. Confirmar na tela (`dev`): 15 s do US2000, selo da boleta e o gráfico com push.
3. Corrigir a mensagem do commit `4e3f54f67` (`\n` literal, coautoria ausente). Exige nova permissão.
4. Religar o motor só depois de aprovação, com as mudanças de conexão prontas.
5. Confirmar se o redeploy da MetaAPI foi enviado. A API e o painel já mostram `CONNECTED`, então talvez não precise.
6. Seguir com a segunda passada do visual, após o Cleber aprovar a direção do protótipo.
7. Observar os avisos "downgraded" da MetaAPI para o US2000.

## 10. Regras de trabalho que valeram nesta sessão

- Commit e push só com autorização explícita. O classificador de ações bloqueou um commit; a autorização veio apenas para um comando exato.
- Motor de trading só religa com aprovação do Cleber.
- Ações que mudam a conta compartilhada (como redeploy) precisam de confirmação antes.
- Números sempre com a origem (log, API, medição). Quando não der para confirmar, dizer que não deu.
