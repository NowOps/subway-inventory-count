import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const CountDate = require('../assets/count-date.js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function memoryStorage(seed = {}) {
  const data = {...seed};
  return {
    getItem: key => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    removeItem: key => {
      delete data[key];
    },
    data
  };
}

assert.equal(
  CountDate.cutoffText('2027-01-01'),
  'Complete and submit by 8 AM Vancouver time, Friday, January 1, 2027.'
);
assert.equal(
  CountDate.cutoffText('2027-02-01'),
  'Complete and submit by 8 AM Vancouver time, Monday, February 1, 2027.'
);
assert.equal(
  CountDate.cutoffText('2027-03-01'),
  'Complete and submit by 8 AM Vancouver time, Monday, March 1, 2027.'
);

assert.equal(CountDate.resolveCountDate({search: '?date=2027-01-01'}), '2027-01-01');
assert.equal(CountDate.resolveCountDate({search: '?count_date=2027-02-01'}), '2027-02-01');
assert.equal(CountDate.resolveCountDate({hash: '#submit=abc&date=2027-03-01'}), '2027-03-01');
assert.equal(
  CountDate.resolveCountDate({
    search: '?demo&date=2027-01-01',
    hash: '#submit=abc'
  }),
  '2027-01-01'
);
assert.equal(
  CountDate.resolveCountDate({
    search: '?date=2027-01-01',
    config: {count_date_override: '2027-05-01'}
  }),
  '2027-01-01'
);
assert.equal(
  CountDate.resolveCountDate({
    config: {count_date_override: '2027-05-01'}
  }),
  '2027-05-01'
);

// A missing invitation date must not fall back to the clock.
assert.equal(CountDate.resolveCountDate({now: new Date('2026-12-30T20:00:00Z')}), '');
assert.equal(CountDate.resolveCountDate({search: '?demo'}), '');
assert.equal(CountDate.resolveCountDate({search: '?date=not-a-date'}), '');
assert.equal(CountDate.resolveCountDate({}), '');

const session = memoryStorage();
assert.equal(
  CountDate.resolveCountDate({
    search: '?date=2027-01-01',
    session,
    storeId: '6761',
    demo: false
  }),
  '2027-01-01'
);
assert.equal(
  CountDate.resolveCountDate({
    search: '',
    hash: '',
    session,
    storeId: '6761',
    demo: false
  }),
  '2027-01-01'
);
assert.equal(
  CountDate.resolveCountDate({
    search: '?date=2027-02-01',
    session,
    storeId: '6761',
    demo: false
  }),
  '2027-02-01'
);

const catalogHashes = {
  '6761': 'bc582d9fc4f89799dfe1d57a548c5bc71701f537236a9e69b1e33971ea733daa',
  '22026': '62634d7f143257b2339503f90ea92d96e77fad06f34f806c76f988d6e8726235'
};
const expectedRaw = {
  '6761': 'f322ad84cdcef83b2d02cb6b155492417225dc02847aba433dfd742838a9cb2e',
  '22026': '59495883f2c7c2c6ebe8f855a0514d917e56b26308e39347a248134ca55c76ec'
};

for (const store of Object.keys(catalogHashes)) {
  const html = readFileSync(join(root, store, 'index.html'), 'utf8');
  assert.match(html, /assets\/count-date\.js/);
  assert.match(html, /NowOpsCountDate\.resolveCountDate/);
  assert.match(html, /NowOpsCountDate\.cutoffText/);
  assert.match(html, /MISSING_DATE_MESSAGE/);
  assert.doesNotMatch(html, /monthEndCountDate/);
  assert.doesNotMatch(html, /2026-12-01/);
  assert.doesNotMatch(html, /Tuesday, December 1, 2026/);
  const configMatch = html.match(/<script id="inventory-config" type="application\/json">(.*?)<\/script>/s);
  assert.ok(configMatch, store + ' is missing inventory-config');
  const config = JSON.parse(configMatch[1]);
  assert.equal(config.catalog_sha256, catalogHashes[store]);
  assert.equal(config.catalog.version, 'FOOD-01-v3-2026-11-30');
  assert.equal(config.catalog.store_id, store);
  const raw = configMatch[1];
  const catalogRaw = raw.slice(raw.indexOf('"catalog":') + 10, -1);
  const rawDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(catalogRaw));
  const rawHex = Array.from(new Uint8Array(rawDigest), b => b.toString(16).padStart(2, '0')).join('');
  assert.equal(rawHex, expectedRaw[store], store + ' embedded catalog bytes changed');
}

const helper = readFileSync(join(root, 'assets/count-date.js'), 'utf8');
assert.doesNotMatch(helper, /monthEndCountDate/);
assert.doesNotMatch(helper, /day >= 25/);

console.log('count-date tests passed');
console.log('invitation date 2027-01-01 ->', CountDate.cutoffText('2027-01-01'));
console.log('missing date ->', JSON.stringify(CountDate.resolveCountDate({search: '?demo'})));
