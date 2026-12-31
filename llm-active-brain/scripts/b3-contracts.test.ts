// npx tsx scripts/b3-contracts.test.ts
import assert from 'node:assert/strict';
import { contractCode, expiryDate, frontContract, grossPnlBrl } from '../src/b3/contracts';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const at = (s: string) => new Date(`${s}T12:00:00Z`);

assert.equal(contractCode('WIN', 2026, 12), 'WINZ26');
assert.equal(contractCode('WDO', 2027, 1), 'WDOF27');
assert.equal(iso(expiryDate('WIN', 2026, 12)), '2026-12-16');
assert.equal(iso(expiryDate('WIN', 2027, 2)), '2027-02-17');
assert.equal(iso(expiryDate('WDO', 2027, 1)), '2027-01-01'); // sem lista de feriados
assert.equal(iso(expiryDate('WDO', 2027, 1, new Set(['2027-01-01']))), '2027-01-04');
assert.equal(frontContract('WIN', at('2026-12-01')), 'WINZ26');
assert.equal(frontContract('WIN', at('2026-12-16')), 'WING27');
assert.equal(frontContract('WDO', at('2026-12-01')), 'WDOF27');
assert.equal(frontContract('WDO', at('2027-01-04')), 'WDOG27');
assert.equal(grossPnlBrl('WIN', 'LONG', 130000, 130200, 1), 40);
assert.equal(grossPnlBrl('WDO', 'SHORT', 5400, 5405, 1), -50);
assert.throws(() => grossPnlBrl('WIN', 'LONG', 1, 2, 0.5));
console.log('b3-contracts: OK');
