// Muda SÓ o intervalo de cotação da conta MetaAPI (segundos; 0 = cada variação) e redeploya. Rodar em streaming-relay/.
// Uso: node scripts/set-quote-interval.cjs 0    | Desfazer: node scripts/set-quote-interval.cjs 2.5
const fs = require('fs');
const M = require('metaapi.cloud-sdk'); const MetaApi = M.default || M;
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const want = Number(process.argv[2]);
if (process.argv[2] === undefined || !(want >= 0)) { console.log('informe o intervalo em segundos'); process.exit(1); }
const KEEP = ['name', 'server', 'magic', 'tags', 'resourceSlots', 'copyFactoryResourceSlots', 'reliability', 'region', 'type', 'login', 'symbol', 'quoteStreamingIntervalInSeconds'];
const snap = (d) => Object.fromEntries(KEEP.map((k) => [k, JSON.stringify(d[k])]));
(async () => {
  const a = await new MetaApi(env.METAAPI_TOKEN).metatraderAccountApi.getAccount(env.METAAPI_ACCOUNT_ID);
  const d = a._data, before = snap(d);
  const dto = { name: d.name, magic: d.magic, // sem server: enviá-lo exige a senha do MT5
    quoteStreamingIntervalInSeconds: want };
  for (const k of ['tags', 'resourceSlots', 'copyFactoryResourceSlots']) if (d[k] !== undefined) dto[k] = d[k];
  await a.update(dto);
  const after = snap(a._data);
  const changed = KEEP.filter((k) => before[k] !== after[k]);
  console.log('mudou:', changed.map((k) => `${k} ${before[k]} -> ${after[k]}`).join(' | ') || 'nada');
  if (changed.some((k) => k !== 'quoteStreamingIntervalInSeconds')) { console.log('ATENCAO: outro campo mudou; sem redeploy.'); process.exit(1); }
  if (!changed.length) process.exit(0);
  await a.redeploy();
  const t0 = Date.now();
  while (Date.now() - t0 < 100000) {
    await new Promise((r) => setTimeout(r, 5000)); await a.reload();
    if (Date.now() - t0 > 14000 && a.state === 'DEPLOYED' && a.connectionStatus === 'CONNECTED') break;
  }
  console.log('estado:', a.state, a.connectionStatus, Math.round((Date.now() - t0) / 1000) + 's');
  process.exit();
})().catch((e) => { console.log('erro:', e.message, JSON.stringify(e.details || '').slice(0, 400)); process.exit(1); });
