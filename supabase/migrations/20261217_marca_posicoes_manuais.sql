-- 2026-12-17: marca como MANUAIS as posicoes abertas direto no MT5 que a reconciliacao adotou.
-- Decisao do Cleber: a IA nao interfere nem absorve posicao aberta por ele; so gerencia o que ela mesma abriu.
-- Nao altera status, precos, P&L nem broker_position_id. So registra a origem, com trilha de auditoria
-- (trigger ai_trades_audit_trigger grava old/new em ai_trades_audit_log).
-- Criterio: ai_reasoning comeca com "Ordem aberta fora da plataforma" (mesma marca que isExternalManualPosition usa no motor).

update ai_trades
set correction_reason = 'Posicao aberta manualmente no MT5 (Cleber), adotada pela reconciliacao antes da regra de 17/12. Nao e decisao da IA: IA nao gerencia, nao fecha, nao conta nos tetos.',
    corrected_at = now(),
    original_values = jsonb_build_object('correction_reason', correction_reason, 'corrected_at', corrected_at)
where id in (
  '68d11014-9055-4131-a288-c5a821625f5a', -- BTCUSD SHORT 1258354367 (ainda OPEN)
  '6337905f-67c3-4fe8-a0ed-fe9c8e81c85a', -- BTCUSD SHORT 1258345588 (CLOSED 23:30)
  'ff72651e-4192-4a60-a81c-474cb3c5cb4b', -- BTCUSD SHORT 1258345583 (CLOSED 23:30)
  'f10dfae6-9b90-4de4-ad26-011b2d93fd15', -- BTCUSD SHORT 1258339876 (CLOSED 23:30)
  '6613c09a-e627-4a82-96ce-a2c7a5c1cf0e'  -- BTCUSD LONG 1258347578 (CLOSED 23:19)
)
  and ai_reasoning like 'Ordem aberta fora da plataforma%';

-- Conferencia (deve retornar 5 linhas):
-- select id, symbol, side, status, correction_reason, corrected_at from ai_trades where correction_reason like 'Posicao aberta manualmente%';
