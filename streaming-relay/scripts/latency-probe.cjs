// Probe read-only: assina o canal turbo-main-channel com a chave anon (mesma do app)
// e mede: broker->relay (ts - tick_time), relay->cliente (agora - ts), total (agora - tick_time).
const fs = require('fs');
const path = require('path');
const RELAY = '/Users/clebercouto/Projects/we-expand/Neural-Day-Trader/streaming-relay';
const { createClient } = require(path.join(RELAY, 'node_modules/@supabase/supabase-js'));
const infoSrc = fs.readFileSync('/Users/clebercouto/Projects/we-expand/Neural-Day-Trader/utils/supabase/info.tsx', 'utf8');
const pid = infoSrc.match(/projectId\s*=\s*["']([^"']+)["']/)[1];
const key = infoSrc.match(/publicAnonKey\s*=\s*["']([^"']+)["']/)[1];
const sb = createClient(`https://${pid}.supabase.co`, key, { realtime: { params: { eventsPerSecond: 100 } } });
const DURATION_MS = Number(process.argv[2] || 120000);
const rows = { bySymbol: {} };
const all = { b2r: [], r2c: [], total: [], btc_r2c: [] };
const pct = (arr, p) => { if (!arr.length) return NaN; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const fmt = (arr) => arr.length ? `n=${arr.length} p50=${pct(arr,0.5).toFixed(0)} p90=${pct(arr,0.9).toFixed(0)} p99=${pct(arr,0.99).toFixed(0)} max=${Math.max(...arr).toFixed(0)} ms` : 'sem dados';
const ch = sb.channel('turbo-main-channel', { config: { broadcast: { self: false } } });
ch.on('broadcast', { event: 'price-update' }, ({ payload }) => {
  const now = Date.now();
  const ts = payload.timestamp ? Date.parse(payload.timestamp) : NaN;
  if (!isFinite(ts)) return;
  const r2c = now - ts;
  if (payload.asset_symbol === 'BTCUSD') { all.btc_r2c.push(r2c); return; }
  all.r2c.push(r2c);
  if (payload.tick_time) {
    const tt = Date.parse(payload.tick_time);
    const b2r = ts - tt;
    all.b2r.push(b2r);
    all.total.push(now - tt);
    (rows.bySymbol[payload.asset_symbol] ||= []).push(now - tt);
  }
});
ch.subscribe((status) => console.log('[probe] canal:', status));
const t0 = Date.now();
const timer = setInterval(() => {
  console.log(`[probe] +${Math.round((Date.now()-t0)/1000)}s  broker->relay: ${fmt(all.b2r)} | relay->cliente: ${fmt(all.r2c)} | TOTAL: ${fmt(all.total)} | BTC relay->cliente: ${fmt(all.btc_r2c)}`);
}, 30000);
setTimeout(() => {
  clearInterval(timer);
  console.log('\n[probe] RESUMO FINAL');
  console.log('broker->relay  :', fmt(all.b2r));
  console.log('relay->cliente :', fmt(all.r2c));
  console.log('TOTAL (broker->cliente):', fmt(all.total));
  console.log('BTC relay->cliente:', fmt(all.btc_r2c));
  for (const [s, arr] of Object.entries(rows.bySymbol)) console.log(`  ${s.padEnd(8)} total ${fmt(arr)}`);
  process.exit(0);
}, DURATION_MS);
