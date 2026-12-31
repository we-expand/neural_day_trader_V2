import assert from "node:assert/strict";
import { autotradingBlockedRemainingMs, isAutotradingBlockedError, isTradeDisabledError, markAutotradingBlocked } from "../src/symbolTradeCooldown.js";
// Texto real do log de 29/12, 12:44 BRT.
const real = "MetaTrader recusou: Autotrading disabled by server (TRADE_RETCODE_SERVER_DISABLES_AT)";
assert.equal(isAutotradingBlockedError(real), true);
assert.equal(isTradeDisabledError(real), false);
assert.equal(isAutotradingBlockedError("Trade is disabled (TRADE_RETCODE_TRADE_DISABLED)"), false);
assert.equal(isAutotradingBlockedError(undefined), false);
assert.equal(autotradingBlockedRemainingMs("u", 0), 0);
const until = markAutotradingBlocked("u", 1000);
assert.ok(autotradingBlockedRemainingMs("u", 2000) > 0);
assert.equal(autotradingBlockedRemainingMs("outro", 2000), 0);
assert.equal(autotradingBlockedRemainingMs("u", until), 0);
console.log("ok: 8 verificacoes");
