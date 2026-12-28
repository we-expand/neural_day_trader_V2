# Sessão 2026-12-22 — queda da MetaAPI, relay parado e travamento no Mac

Estado no fim da sessão (~03:45 UTC). Nenhum commit feito. Nada foi
reiniciado além do que está descrito aqui.

## 1. O que caiu

**MetaAPI (conta compartilhada da plataforma)**
- Conta `DEPLOYED`, mas `connectionStatus: DISCONNECTED` em **duas regiões ao mesmo tempo**:
  - `london` (primária) — DISCONNECTED
  - `backup-new-york` (réplica) — DISCONNECTED
- Mesmo padrão do incidente de 11/09: quando as duas regiões caem juntas, a causa não é a região de Londres. Aponta para o lado do broker ou do provedor.
- REST da MetaAPI devolve **HTTP 429** para preço e candles:
  - `mt5-prices` com EURUSD: HTTP 200 no envelope, mas `price: null` e `error: "HTTP 429"`.
  - `mt5-candles-history` com EURUSD 1h: HTTP 502 `METAAPI_ERROR` ("MetaAPI falhou após 3 tentativas"), `detail: HTTP 429`.
- `broker/execute` com HTTP 502 nos logs da Edge Function.

**Relay de preço (`streaming-relay`)**
- Entrou em crash loop: `Erro fatal: timeout: account.waitConnected`, repetido a cada ~15 s pelo launchd.
- Esse loop martela a conta compartilhada, o mesmo tipo de problema que causou o incidente de 23/07.

## 2. O que continua de pé

- Supabase Auth (`/auth/v1/health`): 200.
- Edge Function `server` (`mt5-prices` para BTCUSD): 200, preço real via Binance (`source: binance`).
- Alias dev da Vercel: responde. A resposta anônima cai na tela de login da Vercel, que é o comportamento esperado para deployment protegido.
- Motor LLM (`llm-active-brain`, PID 40999, iniciado 00:28): rodando. Não foi reiniciado nem alterado nesta sessão.

## 3. Ação tomada

- **Relay parado** com `launchctl bootout gui/$(id -u)/com.neuralday.streaming-relay`, autorizado pelo Cleber.
  - Confirmado: agente removido do launchd, processo `dist/index.js` (PID 43684) encerrado, nenhum processo do relay restante.
  - O agente não reinicia sozinho.
- Para religar quando a MetaAPI voltar (confirmar o caminho do plist antes):
  ```bash
  launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.neuralday.streaming-relay.plist
  ```

## 4. Travamento no Mac (desktop)

Relato do Cleber: site, API e plataforma travaram no computador, mas o celular funcionava.

Medição:
- Supabase e Vercel respondem normalmente pela rede do Mac (DNS resolve, 30 ms e 320 ms).
- Pressão de memória: swap em 3,9 GB de 5 GB; pouca RAM livre.
- Consumos relevantes na hora da medição:
  - WindowServer com ~45% de CPU.
  - Claude Desktop renderer com ~617 MB e ~27% de CPU.
  - Várias abas do Chrome, com renderers de 200–300 MB cada.
  - Terminal do MetaTrader 5 (`terminal64.exe`) rodando no Mac, ~270 MB.
- Conclusão: o problema é local a esta máquina, não dos serviços. O celular não depende do Mac.

Não foi possível fechar abas do Chrome: o macOS bloqueou o AppleScript (`-1743`, automação não autorizada). Não houve reinício do Mac nem encerramento de apps.

## 5. Pendências

- **Dado de MT5 indisponível** até a MetaAPI reconectar. O gráfico de qualquer ativo MT5 (EURUSD, XAUUSD, índices etc.) não tem candle nem preço real. Não há dado fabricado; o app deve mostrar erro.
- **Gráfico do "Shao" não identificado.** Não encontrei "Shao" em `public.users`, `auth.users` (metadados), `chart_templates`, `strategies` nem em `ai_trades`, nem no código. Confirmar qual ativo ele mostra: se for MT5, a causa é esta queda; se for cripto, é outro problema.
- **Relay religado** só depois que a conta voltar a `CONNECTED`, e sem o loop de reconexão.
- **Pressão de memória no Mac:** fechar abas e apps pesados, ou reiniciar. Motor precisa ser religado pelo painel, não pelo shell.
- **Achado de config (sem relação com a queda):** `src/imports/` e `supabase/functions/server/kv_store_resilient.tsx` ainda citam o projeto Supabase antigo `bgarakvnuppzkugzptsr`. O runtime usa `wyvdsxtcmizettljxtbg`. Limpar quando houver janela.

## 6. Referências

- Incidentes parecidos: `SESSAO_2026-09-11_...` (conta com as duas regiões caídas) e o incidente de 23/07 do relay (loop de reconexão contra a conta compartilhada).
- Memória do projeto: "Nunca reiniciar o LLM Brain sem pedir", "Controle da IA só pelo painel".
