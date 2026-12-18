/**
 * Teste de conexão B3, SOMENTE LEITURA (não envia ordem).
 * A conta da corretora precisa já estar adicionada na MetaAPI.
 *   B3_METAAPI_ACCOUNT_ID=<id> METAAPI_TOKEN=<token> npx tsx scripts/b3-connection-check.ts
 */
import { frontContract, type B3Root } from '../src/b3/contracts';

const token = process.env.METAAPI_TOKEN;
const accountId = process.env.B3_METAAPI_ACCOUNT_ID;
if (!token || !accountId) {
  console.error('Defina METAAPI_TOKEN e B3_METAAPI_ACCOUNT_ID.');
  process.exit(1);
}

async function get(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'auth-token': token! }, signal: AbortSignal.timeout(30_000) });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
  return JSON.parse(body);
}

async function main() {
  const account = await get(`https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts/${accountId}`);
  console.log(`Conta: servidor=${account.server} estado=${account.state} conexão=${account.connectionStatus} região=${account.region}`);

  const api = `https://mt-client-api-v1.${account.region}.agiliumtrade.ai/users/current/accounts/${accountId}`;
  const market = `https://mt-market-data-client-api-v1.${account.region}.agiliumtrade.ai/users/current/accounts/${accountId}`;

  const info = await get(`${api}/account-information`);
  console.log(`Moeda=${info.currency} saldo=${info.balance} tipo=${info.type} modo=${info.marginMode}`);

  const symbols: string[] = await get(`${api}/symbols`);
  for (const root of ['WIN', 'WDO'] as B3Root[]) {
    const expected = frontContract(root);
    console.log(`\n${root}: esperado ${expected}; disponíveis: ${symbols.filter((s) => s.startsWith(root)).slice(0, 15).join(', ') || 'nenhum'}`);
    if (!symbols.includes(expected)) continue;
    const spec = await get(`${api}/symbols/${expected}/specification`);
    console.log(`  tickSize=${spec.tickSize} contractSize=${spec.contractSize} volumeMin=${spec.minVolume} expiração=${spec.expirationTime ?? '-'}`);
    const price = await get(`${api}/symbols/${expected}/current-price`);
    console.log(`  bid=${price.bid} ask=${price.ask} hora=${price.time}`);
    const candles = await get(`${market}/historical-market-data/symbols/${expected}/timeframes/5m/candles?limit=5`);
    console.log(`  velas 5m recebidas=${candles.length} última=${candles.at(-1)?.time ?? '-'}`);
  }
}

main().catch((e) => {
  console.error(`FALHOU: ${e.message}`);
  process.exit(1);
});
