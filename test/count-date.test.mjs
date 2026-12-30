import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const CountDate = require('../assets/count-date.js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function vancouverNoon(isoDate) {
  // Noon in Vancouver is 20:00 UTC during PST (UTC-8) and 19:00 UTC during PDT.
  // Use a UTC instant that is still the same Vancouver calendar day year-round:
  // 20:00 UTC is 12:00 PST and 13:00 PDT.
  return new Date(isoDate + 'T20:00:00Z');
}

const samples = [
  ['2026-12-30', '2027-01-01'],
  ['2027-01-05', '2027-01-01'],
  ['2027-01-26', '2027-02-01'],
  ['2027-02-03', '2027-02-01'],
  ['2026-12-24', '2026-12-01'],
  ['2026-12-25', '2027-01-01'],
  ['2027-01-01', '2027-01-01'],
  ['2027-01-09', '2027-01-01'],
  ['2027-01-10', '2027-01-01'],
  ['2027-01-24', '2027-01-01'],
  ['2027-01-25', '2027-02-01']
];

for (const [today, expected] of samples) {
  const actual = CountDate.monthEndCountDate(vancouverNoon(today));
  assert.equal(actual, expected, today + ' should open ' + expected);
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
  CountDate.resolveCountDate({now: vancouverNoon('2026-12-30')}),
  '2027-01-01'
);
assert.equal(
  CountDate.resolveCountDate({
    now: vancouverNoon('2026-12-30'),
    search: '?date=2027-03-01'
  }),
  '2027-03-01'
);
assert.equal(
  CountDate.resolveCountDate({
    now: vancouverNoon('2026-12-30'),
    search: '?count_date=2027-04-01'
  }),
  '2027-04-01'
);
assert.equal(
  CountDate.resolveCountDate({
    now: vancouverNoon('2026-12-30'),
    config: {count_date_override: '2027-05-01'}
  }),
  '2027-05-01'
);
assert.equal(
  CountDate.resolveCountDate({
    now: vancouverNoon('2026-12-30'),
    search: '?date=2027-03-01',
    config: {count_date_override: '2027-05-01'}
  }),
  '2027-03-01'
);
assert.equal(
  CountDate.resolveCountDate({
    now: vancouverNoon('2026-12-30'),
    search: '?date=not-a-date'
  }),
  '2027-01-01'
);

// Vancouver evening of Dec 30 is still Dec 30 locally, even after UTC midnight.
assert.equal(
  CountDate.monthEndCountDate(new Date('2026-12-31T06:30:00Z')),
  '2027-01-01'
);
assert.equal(CountDate.vancouverYMD(new Date('2026-12-31T06:30:00Z')).day, 30);

const catalogHashes = {
  '6761': 'bc582d9fc4f89799dfe1d57a548c5bc71701f537236a9e69b1e33971ea733daa',
  '22026': '62634d7f143257b2339503f90ea92d96e77fad06f34f806c76f988d6e8726235'
};

for (const store of Object.keys(catalogHashes)) {
  const html = readFileSync(join(root, store, 'index.html'), 'utf8');
  assert.match(html, /assets\/count-date\.js/);
  assert.match(html, /NowOpsCountDate\.resolveCountDate/);
  assert.match(html, /NowOpsCountDate\.cutoffText/);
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
  const expectedRaw = {
    '6761': 'f322ad84cdcef83b2d02cb6b155492417225dc02847aba433dfd742838a9cb2e',
    '22026': '59495883f2c7c2c6ebe8f855a0514d917e56b26308e39347a248134ca55c76ec'
  };
  assert.equal(rawHex, expectedRaw[store], store + ' embedded catalog bytes changed');
}

console.log('count-date tests passed');
console.log(samples.map(([today, expected]) => today + ' -> ' + expected).join('\n'));
console.log(CountDate.cutoffText('2027-01-01'));
