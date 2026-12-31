// Idade do preço NA TELA (agora - hora do tick na corretora), amostrada a cada 100 ms. Só leitura. Rodar na raiz do projeto.
// Diferente do latency-probe: inclui a espera entre um tick e outro, que é o que o usuário enxerga.
const fs = require('fs');
const { createClient } = require('../node_modules/@supabase/supabase-js');
const info = fs.readFileSync('utils/supabase/info.tsx', 'utf8');
const pick = (n) => info.match(new RegExp(n + '\\s*=\\s*["\']([^"\']+)'))[1];
const sb = createClient(`https://${pick('projectId')}.supabase.co`, pick('publicAnonKey'));
const last = {}, ages = {}, ticks = {};
sb.channel('turbo-main-channel').on('broadcast', { event: 'price-update' }, ({ payload: p }) => {
  if (!p.tick_time) return;
  last[p.asset_symbol] = Math.max(last[p.asset_symbol] || 0, Date.parse(p.tick_time));
  ticks[p.asset_symbol] = (ticks[p.asset_symbol] || 0) + 1;
}).subscribe();
setInterval(() => { for (const s in last) (ages[s] ??= []).push(Date.now() - last[s]); }, 100);
setTimeout(() => {
  for (const s of ['BTCUSD', 'US30', 'NAS100', 'SPX500', 'US2000', 'UKOUSD', 'XETUSD', 'EURUSD']) {
    const a = (ages[s] || []).sort((x, y) => x - y);
    if (a.length) console.log(s.padEnd(7), 'ticks', String(ticks[s]).padStart(4), '| idade mediana', a[a.length >> 1], 'ms | p90', a[Math.floor(a.length * 0.9)], 'ms');
    else console.log(s.padEnd(7), 'sem ticks');
  }
  process.exit();
}, Number(process.argv[2] || 45000));
