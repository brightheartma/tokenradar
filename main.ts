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
const ledger:Record<string,number>={Ranked:0,Recorded:0,Products:0,Related:0,Unresolved:0};
const product=(p:Protocol)=>/bridge|liquid (re)?staking|restaked btc|^cex$/i.test(p.category||'') ||
  /\b(wrapped|staked|staking|bridged|restaking|lst|lsd)\b|^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(p.name);
const family=(s:string)=>s.toLowerCase().split(/[^a-z0-9]+/)[0];
const families=new Set(snapshot.protocols.filter(recorded).flatMap(p=>[family(p.slug),family(p.name)]).filter(s=>s.length>=3));
function classify(p:Protocol) {
  if(product(p)) return 'Products';
  if(recorded(p)) return 'Recorded';
  if(watch.has(p.slug)) return 'Ranked';
  if(/staking|wrapper|anchor btc|decentralized btc/i.test(p.category||'')) return 'Products';
  if(families.has(family(p.slug)) || families.has(family(p.name)) || /v[0-9]+$/i.test(p.slug) || /(?:^|[- ])v\d+\b|\bvaults?\b|\b(?:aflp|aveth|ftusd|fiusd|thbill)\b/i.test(p.slug)) return 'Related';
  if(p.tvl_usd>=snapshot.floor_usd) return 'Unresolved';
  return 'Ranked';
}
const pool=snapshot.protocols.filter(p=>!product(p));
const model=models(pool,snapshot.as_of);
const rows=snapshot.protocols.flatMap(p=>{
  const bucket=classify(p);
  ledger[bucket]++;
  if(bucket!=='Ranked')return [];
  const odds=model.odds.predict(p);
  const launch=Math.round(Math.exp(model.value.predict(p)));
  const implied=Math.max(1,Math.round(odds*launch));
  const days=age(p,snapshot.as_of);
  const nearest=model.priced.map(t=>({name:t.name,cap:t.mcap_usd,tvl:t.tvl_usd,category:t.category,
    distance:Math.abs(Math.log(t.tvl_usd/p.tvl_usd))+(t.category===p.category?0:2)}))
    .sort((a,b)=>a.distance-b.distance).slice(0,3);
  return [{slug:p.slug,name:p.name,category:p.category||'Other',chains:p.chains,watch:watch.has(p.slug),
    tvl:p.tvl_usd,change:p.change_7d,days,odds,launch,nearest,implied_value_usd:implied,
    low:Math.max(1,Math.round(implied*Math.exp(model.value.lo))),high:Math.round(implied*Math.exp(model.value.hi)),
    ...fieldPlan(p,days,implied)}];
}).sort((a,b)=>b.implied_value_usd-a.implied_value_usd || a.slug.localeCompare(b.slug))
  .map((p,index)=>({...p,rank:index+1}));
const covered=rows.filter(p=>p.watch).length;
if(covered!==watch.size) throw Error('Missing watchlist member');
const excludedOnBoard=rows.filter(r=>product(snapshot.protocols.find(p=>p.slug===r.slug)!)).length;
const board={excludedOnBoard,as_of:snapshot.as_of,examined:snapshot.protocols.length,ledger,covered,watchCount:watch.size,
  priced:model.priced.length,oddsN:pool.length,value:model.value.metrics,odds:model.odds.metrics,rows};
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'board.json'),JSON.stringify(board)+'\n');
writeFileSync(join(out,'data.js'),'window.FIELD_DATA='+JSON.stringify(board)+';\n');
for (const directory of ['dashboard','screenshots']) cpSync(join(root,directory),join(out,directory),{recursive:true});
writeFileSync(join(out,'dossier.json'),buildDossier(out,{text_max_bytes:65536}));
