import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { fieldPlan } from './lib/plan.ts';

import { models, age, recorded, type Protocol } from './lib/model.ts';
type Snapshot = { as_of: string, floor_usd: number, protocols: Protocol[], watchlist: string[] };

function option(name: string, fallback: string) {
  const inline = process.argv.find(arg => arg.startsWith(name + '='));
  if (inline) return inline.slice(name.length + 1);
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : process.argv[index + 1];
}

const input = option('--input', '/input/snapshot.json');
const out = resolve(option('--output', process.env.MAKEFUN_OUTPUT_DIR || '/output'));
const root = fileURLToPath(new URL('.', import.meta.url));
const snapshot: Snapshot = JSON.parse(readFileSync(input.endsWith('.json') ? input : join(input, 'snapshot.json'), 'utf8'));
const watch = new Set(snapshot.watchlist);
const ledger:Record<string,number>={Ranked:0,Recorded:0,Products:0,Related:0};
const productCategory = /bridge|liquid (re)?staking|restaked btc|^cex$/i;
const productName = /\b(wrapped|staked|staking|bridged|restaking|lst|lsd)\b|^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;
const secondaryProduct = /staking|wrapper|anchor btc|decentralized btc/i;
const relatedName = /v[0-9]+$|(?:^|[- ])v\d+\b|\bvaults?\b|\b(?:aflp|aveth|ftusd|fiusd|thbill)\b/i;
function product(protocol:Protocol) {
  return productCategory.test(protocol.category ?? '') || productName.test(protocol.name);
}
function familyKeys(protocol:Protocol) {
  return [protocol.slug, protocol.name].map(label => label.toLowerCase().split(/[^a-z0-9]+/, 1)[0]);
}
const recordedFamilies = new Set(snapshot.protocols
  .filter(recorded)
  .flatMap(familyKeys)
  .filter(key => key.length >= 3));

function classify(protocol:Protocol) {
  if (product(protocol)) return 'Products';
  if (recorded(protocol)) return 'Recorded';
  if (watch.has(protocol.slug)) return 'Ranked';

  if (secondaryProduct.test(protocol.category ?? '')) return 'Products';
  const sharedFamily = familyKeys(protocol).some(key => recordedFamilies.has(key));
  if (sharedFamily || relatedName.test(protocol.slug)) return 'Related';
  // Clean non-product, non-recorded protocols above the floor are parent-grouped in DefiLlama; rank them and tag them transparently.
  return 'Ranked';
}
const pool=snapshot.protocols.filter(p=>!product(p));
const model=models(pool,snapshot.as_of);
function priceCandidate(p: Protocol) {
  const odds = model.odds.predict(p);
  const launch = Math.round(Math.exp(model.value.predict(p)));
  const implied = Math.max(1, Math.round(launch * odds));
  const days = age(p, snapshot.as_of);
  const nearest = model.priced.map(peer => {
    const sizeGap = Math.abs(Math.log(peer.tvl_usd / p.tvl_usd));
    const distance = sizeGap + (p.category === peer.category ? 0 : 2);
    const loo = model.peerLoo.get(peer.slug)!;
    return { name:peer.name, category:peer.category, cap:peer.mcap_usd, tvl:peer.tvl_usd, loo, distance };
  }).sort((a, b) => a.distance - b.distance).slice(0, 6);

  return {
    slug:p.slug, name:p.name, category:p.category || 'Other', chains:p.chains,
    watch:watch.has(p.slug),
    tier:watch.has(p.slug)?'Watchlist':p.tvl_usd>=snapshot.floor_usd?'Parent-grouped':'Early',
    tvl:p.tvl_usd, change:p.change_7d, days,
    odds, launch, nearest, implied_value_usd:implied,
    capFit:model.value.explain(p), proxyFit:model.odds.explain(p),
    low:Math.max(1, Math.round(implied * Math.exp(model.value.lo))),
    high:Math.round(implied * Math.exp(model.value.hi)),
    p25:Math.max(1, Math.round(implied * Math.exp(model.value.q25))),
    p75:Math.round(implied * Math.exp(model.value.q75)),
    ...fieldPlan(p, days, implied)
  };
}

// Plain-language reason for every set-aside protocol, shown in the ledger and the screened list.
function reason(protocol:Protocol, lane:string) {
  const c = protocol.category ?? '', n = protocol.name;
  if (lane === 'Products') {
    if (/^cex$/i.test(c) || /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(n) && /cex/i.test(c)) return 'Exchange custody, not a protocol launch';
    if (/\bwrapped\b/i.test(n) || /bitcoin|btc/i.test(n) && /bridge/i.test(c)) return 'Wrapped asset of a live coin';
    if (/staking|staked|restak/i.test(c + ' ' + n)) return 'Staking receipt of a live token';
    if (/bridge/i.test(c)) return 'Bridge for tokens that already trade';
    return 'Wrapper or custodial product';
  }
  if (lane === 'Recorded') return 'Token already trades' + (protocol.symbol ? ' (' + protocol.symbol + ')' : '');
  if (lane === 'Related') return 'Version, vault or family of a live token';
  if (lane === 'Unresolved') return 'Above floor, off watchlist, parent unknown';
  return 'Ranked: no token recorded';
}
const candidates: Protocol[] = [];
const inventory = snapshot.protocols.map(protocol => {
  const lane = classify(protocol);
  ledger[lane]++;
  if (lane === 'Ranked') candidates.push(protocol);
  return { slug:protocol.slug, name:protocol.name, lane, tvl:Math.round(protocol.tvl_usd), why:reason(protocol, lane) };
});
// The traps a TVL-times-multiple board ranks at the top: non-CEX protocols with no token record that are still not launches.
const traps = inventory
  .filter((row, i) => row.lane !== 'Ranked' && row.lane !== 'Recorded' && !recorded(snapshot.protocols[i]) &&
    !/^cex$/i.test(snapshot.protocols[i].category ?? ''))
  .sort((a, b) => b.tvl - a.tvl || a.slug.localeCompare(b.slug)).slice(0, 5);
const rows = candidates.map(priceCandidate)
  .sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug))
  .map((row, index) => ({ ...row, rank:index + 1 }));
const covered = rows.filter(row => row.watch).length;
const excludedOnBoard = candidates.filter(product).length;
if (covered !== watch.size || excludedOnBoard || candidates.some(recorded)) {
  throw Error('Universe classification failed the watchlist or token exclusion check');
}
const board = {
  as_of:snapshot.as_of, examined:inventory.length, inventory, traps, ledger, covered,
  watchCount:watch.size, excludedOnBoard, priced:model.priced.length, oddsN:pool.length,
  value:model.value.metrics, odds:model.odds.metrics, rows
};
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'board.json'),JSON.stringify(board)+'\n');
writeFileSync(join(out,'data.js'),'window.FIELD_DATA='+JSON.stringify(board)+';\n');
for (const directory of ['dashboard','screenshots']) cpSync(join(root,directory),join(out,directory),{recursive:true});
// Include the executable model and plan sources in the judge's offline source digest.
for(const source of ['main.ts','lib/model.ts','lib/plan.ts']){
  cpSync(join(root,source),join(out,'dashboard',source.replace('lib/','')+'.txt'));
}
writeFileSync(join(out,'dossier.json'),buildDossier(out,{text_max_bytes:65536}));
