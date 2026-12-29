import assert from 'node:assert/strict';
import { cryptoBrokerSymbol, cryptoUsesBroker, setBrokerPriceMode } from '../src/app/services/brokerPriceMode';
assert.equal(cryptoUsesBroker('BTCUSD'), false); // DEMO: preço e velas da Binance
assert.equal(cryptoUsesBroker('SOLUSD'), true);
assert.equal(cryptoUsesBroker('ETHUSD'), false); // sem CFD: preço e velas da Binance
setBrokerPriceMode(true);
assert.equal(cryptoUsesBroker('BTCUSD'), true);
assert.equal(cryptoUsesBroker('BTCUSDT'), true);
assert.equal(cryptoUsesBroker('US30'), false);
assert.equal(cryptoBrokerSymbol('XETUSD'), 'XETUSD');
console.log('ok:', cryptoBrokerSymbol('DOGEUSD'), cryptoBrokerSymbol('BTCUSD'));
