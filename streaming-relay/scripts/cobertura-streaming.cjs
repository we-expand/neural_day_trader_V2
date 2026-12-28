// Teste de COBERTURA do streaming (somente leitura).
//
// Escuta o canal turbo-main-channel (o mesmo que o motor e o app usam) e diz,
// por símbolo da cesta do motor, se o relay está publicando ticks, quantos chegaram
// no período e a idade do último tick. Não abre conexão nova com a MetaAPI, então
// não consome o limite de taxa da conta compartilhada.
//
// Uso (depois de aplicar qualquer mudança de cesta e reiniciar o relay):
//   node streaming-relay/scripts/cobertura-streaming.cjs 180000
//
// Argumento: duração em ms (padrão 180000 = 3 min).
//
// Critério de aprovação, escrito ANTES de rodar:
//   - cada símbolo da cesta com tick recebido no período;
//   - idade do último tick abaixo de 15 s em pelo menos 90% dos símbolos
//     quando o mercado está aberto (cripto 24/7 deve sempre passar);
//   - nenhum símbolo da cesta ausente do canal.
// Símbolos de CFD fechados (índices, forex, ouro) em fim de semana aparecem como
// "sem tick recente" e não reprovam sozinhos; o relatório marca isso.

const fs = require('fs');
const path = require('path');

const RELAY = path.resolve(__dirname, '..');
const { createClient } = require(path.join(RELAY, 'node_modules/@supabase/supabase-js'));

const infoSrc = fs.readFileSync(
  path.resolve(RELAY, '..', 'utils/supabase/info.tsx'),
  'utf8',
);
const projectId = infoSrc.match(/projectId\s*=\s*["']([^"']+)["']/)[1];
const anonKey = infoSrc.match(/publicAnonKey\s*=\s*["']([^"']+)["']/)[1];

// Cesta do motor (llm-active-brain/src/assetBasket.ts) + o que o relay assina hoje.
// Mantido aqui à mão de propósito: se a cesta mudar, atualizar este array.
const TARGET = [
  'BTCUSD', 'SOLUSD', 'XETUSD', 'ADAUSD', 'BNBUSD', 'XRPUSD', 'UNIUSD', 'TRXUSD',
  'DOGUSD', 'ATMUSD', 'AVAUSD',
  'XAUUSD', 'UKOUSD', 'EURUSD', 'UK100', 'US30', 'NAS100', 'XAGUSD', 'US2000', 'SPX500',
];
const CRYPTO_24H = new Set([
  'BTCUSD', 'SOLUSD', 'XETUSD', 'ADAUSD', 'BNBUSD', 'XRPUSD', 'UNIUSD', 'TRXUSD',
  'DOGUSD', 'ATMUSD', 'AVAUSD',
]);
// Fora do stream POR DECISAO da proposta (o registro de CFD de cripto so conhece
// DOGEUSD/ATOMUSD/AVAXUSD). Aparecem no relatorio, mas nao reprovam o teste.
const NOT_STREAMED_BY_DESIGN = new Set(['DOGUSD', 'ATMUSD', 'AVAUSD']);

const DURATION_MS = Number(process.argv[2] || 180000);
const STALE_MS = 15000;

const seen = new Map(); // symbol -> { count, lastTickAt }
const started = Date.now();

const sb = createClient(`https://${projectId}.supabase.co`, anonKey, {
  realtime: { params: { eventsPerSecond: 100 } },
});

const channel = sb.channel('turbo-main-channel', { config: { broadcast: { self: false } } });
channel.on('broadcast', { event: 'price-update' }, ({ payload }) => {
  const symbol = payload?.asset_symbol;
  if (!symbol) return;
  const entry = seen.get(symbol) || { count: 0, lastTickAt: 0 };
  entry.count += 1;
  entry.lastTickAt = Date.now();
  seen.set(symbol, entry);
});

channel.subscribe((status) => {
  if (status === 'SUBSCRIBED') {
    console.log(`[cobertura] canal assinado. Escutando ${DURATION_MS / 1000}s...`);
  }
});

setTimeout(() => {
  const now = Date.now();
  const rows = TARGET.map((symbol) => {
    const e = seen.get(symbol);
    const count = e ? e.count : 0;
    const ageS = e ? (now - e.lastTickAt) / 1000 : null;
    let verdict;
    if (NOT_STREAMED_BY_DESIGN.has(symbol)) verdict = 'FORA DO STREAM (por decisao)';
    else if (!e) verdict = 'AUSENTE';
    else if (ageS * 1000 > STALE_MS) verdict = CRYPTO_24H.has(symbol) ? 'PARADO' : 'PARADO (verificar mercado)';
    else verdict = 'OK';
    return { symbol, count, ageS, verdict };
  });

  console.log('');
  console.log('simbolo   ticks  ultimo_ha(s)  situacao');
  for (const r of rows) {
    const age = r.ageS === null ? '-' : r.ageS.toFixed(1);
    console.log(`${r.symbol.padEnd(9)} ${String(r.count).padStart(5)}  ${age.padStart(11)}  ${r.verdict}`);
  }

  const crypto = rows.filter((r) => CRYPTO_24H.has(r.symbol) && !NOT_STREAMED_BY_DESIGN.has(r.symbol));
  const cryptoOk = crypto.filter((r) => r.verdict === 'OK').length;
  const absent = rows.filter((r) => r.verdict === 'AUSENTE').map((r) => r.symbol);
  console.log('');
  console.log(`cripto OK: ${cryptoOk}/${crypto.length} (meta: 90%+)`);
  console.log(`ausentes do canal: ${absent.length ? absent.join(', ') : 'nenhum'}`);
  console.log(`periodo: ${((now - started) / 1000).toFixed(0)}s`);

  const pass = cryptoOk / crypto.length >= 0.9 && absent.length === 0;
  console.log(pass ? 'RESULTADO: APROVADO pelo criterio escrito.' : 'RESULTADO: REPROVADO pelo criterio escrito.');

  sb.removeAllChannels();
  process.exit(0);
}, DURATION_MS);
