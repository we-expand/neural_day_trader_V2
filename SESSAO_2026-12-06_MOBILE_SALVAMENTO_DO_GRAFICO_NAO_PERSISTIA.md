# Sessão 2026-12-06 — Mobile: salvamento automático do gráfico não persistia

## Pedido
Cleber: a configuração salva no gráfico do celular tem que persistir. Sai do app, volta, e indicadores/ajustes/objetos têm que estar lá. Ele achava que não estava funcionando.

## Investigação
- Tabela `chart_favorite_setup` (Supabase `wyvdsxtcmizettljxtbg`) tinha só 1 linha do usuário: `timeframe 1H`, **0 indicadores**, desenhos `BNBUSD:0, BTCUSD:0`, gravada em 2026-12-05 23:51Z (iPhone). Nenhum POST depois disso.
- Log da API: em 2026-12-06 18:08Z o iPhone só leu (GET) o setup vazio — nada restaurado, nada gravado.
- Commit e push do recurso (`22de691b5`) já estavam em `origin/dev`; não era deploy faltando.

## Causa raiz
1. **Assinatura velha no autosave** (`ChartView.tsx`, efeito do salvamento automático): `signatureNow` chamava `captureCurrentChartConfig` do render em que o efeito foi criado (closure congelado; deps só `user.id`, `favoriteRemoteLoaded`, `selectedSymbol`). Indicadores e timeframe ficavam velhos, a assinatura não mudava ao adicionar indicador, e nem o salvamento ao esconder/fechar o app disparava. Só mudança em desenho alterava a assinatura.
2. **Risco de gravar vazio ao remontar**: troca de ativo/timeframe recria o chart vazio (`dispose()+init()`); um save nessa janela podia sobrescrever o setup bom no servidor.

## Correção (só `src/app/components/ChartView.tsx`)
- `signatureNow` usa `captureCurrentChartConfigRef.current()` (ref atualizada a cada render).
- Novo `layoutReadyAtRef`: zerado quando o chart é recriado (junto do reset de `favoriteSetupAppliedRef`), definido como `Date.now() + 2500` quando `initialRestoreDoneRef` vira true. Enquanto 0 ou no futuro, a assinatura devolve `null` e o autosave não grava.
- `trySave`: assinatura `null` zera a linha de base, que é refeita quando o gráfico assenta.
- Intervalo do autosave de 4 s para 2 s.
- `tsc --noEmit`: 418 erros em `ChartView.tsx` antes e depois (preexistentes), nenhum novo.

## Estado / pendências
- **Não testado no celular.** Commit e push entregues ao Cleber (mensagem: `fix(mobile): salvamento automatico do grafico usava assinatura velha e gravava vazio ao remontar`), ainda não confirmados como rodados.
- O que está no servidor hoje é vazio: é preciso configurar de novo uma vez.
- Teste sugerido: abrir pelo alias `dev` da Vercel (nunca URL com hash), adicionar indicador, esperar ~3 s, fechar o app por completo e reabrir. Se não voltar, conferir os POSTs em `chart_favorite_setup` no log do Supabase.
- Não explicado: por que o save de 23:51Z de 05/12 foi vazio (pode ter sido o estado real naquele momento ou o risco 2).
