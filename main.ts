import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { fieldPlan } from './lib/plan.ts';

type Protocol = {
  slug: string, name: string, category: string | null, chains: string[], tvl_usd: number,
  symbol: string | null, gecko_id: string | null, mcap_usd: number | null,
  change_7d: number | null, listed_at: string | null
};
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
const categoryOf = (p: Protocol) => p.category || 'Other';
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function eligible(p: Protocol) {
  if (p.gecko_id || p.symbol || p.mcap_usd !== null) return false;
  if (watch.has(p.slug)) return true;
  if (p.tvl_usd >= snapshot.floor_usd) return false;
  // Focus discovery on operators and standalone markets. Exclude instrument sleeves and branded versions.
  if (!/^(Risk Curators|Dexs|Lending|Uncollateralized Lending|CDP|RWA|Derivatives|Yield Aggregator|Liquidity Manager|Onchain Capital Allocator|Prediction Market|Chain)$/.test(categoryOf(p))) return false;
  if (/(^|-)(vaults?|v[0-9]+|wrapped|staked|bridge|solana|strategies|yield-layer|thbill|thusd|avusd|aveth|mint|aflp|fiusd|ftusd)(-|$)/i.test(p.slug)) return false;
  if (/bridge|staking|restaked|wrapper|anchor btc|decentralized btc|^cex$/i.test(categoryOf(p))) return false;
  if (/\b(wrapped|staked|staking|bridged|restaking|lst|lsd)\b|\s(v\d+(\.\d+)*|\d+\.\d+)$/i.test(p.name)) return false;
  return !/^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(p.name);
}

// Estimate the distribution in log space: the ratios are positive and span orders of magnitude.
type PeerBand = { lower: number, center: number, upper: number, count: number };

function summarize(logRatios: number[]): PeerBand {
  const sorted = logRatios.slice().sort((left, right) => left - right);
  if (!sorted.length) throw new Error('Cannot calibrate without a priced peer');
  function quantile(fraction: number) {
    const position = fraction * (sorted.length - 1);
    const index = Math.floor(position);
    const next = sorted[Math.ceil(position)];
    return sorted[index] + (position - index) * (next - sorted[index]);
  }
  return { lower: quantile(0.25), center: quantile(0.5), upper: quantile(0.75), count: sorted.length };
}

function calibrate(protocols: Protocol[]) {
  const pooled: number[] = [];
  const groups = new Map<string, number[]>();
  for (const peer of protocols) {
    if (!peer.symbol && !peer.gecko_id) continue;
    if (peer.mcap_usd === null || peer.mcap_usd <= 0 || peer.tvl_usd <= 0) continue;
    const logRatio = Math.log(peer.mcap_usd / peer.tvl_usd);
    pooled.push(logRatio);
    const sector = categoryOf(peer);
    const group = groups.get(sector) ?? [];
    group.push(logRatio);
    groups.set(sector, group);
  }
  const sectors = new Map<string, PeerBand>();
  for (const [sector, ratios] of groups) sectors.set(sector, summarize(ratios));
  return { market: summarize(pooled), sectors };
}

const calibration = calibrate(snapshot.protocols);
function estimate(p: Protocol) {
  const { market, sectors } = calibration;
  const sector = sectors.get(categoryOf(p));
  const peers = sector?.count ?? 0;
  const weight = peers / (peers + 8);
  function blended(key: 'lower' | 'center' | 'upper') {
    const local = sector?.[key] ?? market[key];
    return Math.exp(market[key] + weight * (local - market[key]));
  }
  const weeklyReturn = clamp((p.change_7d ?? 0) / 100, -0.6, 0.8);
  const growth = Math.pow(1 + weeklyReturn, 0.24);
  const elapsed = p.listed_at ? Date.parse(snapshot.as_of) - Date.parse(p.listed_at) : NaN;
  const days = Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed / 86400000)) : null;
  const history = days === null ? 1 : 0.86 + 0.22 * Math.min(1, Math.log1p(days) / Math.log1p(730));
  const adjustedTvl = p.tvl_usd * growth * history;
  const dollars = (multiple: number) => Math.max(1, Math.round(adjustedTvl * multiple));
  const multiple = blended('center');
  return {
    multiple, peers, days, growth, history,
    low_usd: dollars(blended('lower')),
    high_usd: dollars(blended('upper')),
    implied_value_usd: dollars(multiple)
  };
}

function rankCandidates(protocols: Protocol[]) {
  const candidates = protocols.filter(eligible).map(protocol => ({
    slug: protocol.slug,
    name: protocol.name,
    category: categoryOf(protocol),
    chains: protocol.chains,
    watch: watch.has(protocol.slug),
    tvl: protocol.tvl_usd,
    change: protocol.change_7d,
    ...estimate(protocol),
    farm_steps: fieldPlan(protocol)
  }));
  candidates.sort((left, right) =>
    right.implied_value_usd - left.implied_value_usd ||
    (left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0)
  );
  let previous = Infinity;
  return candidates.map((candidate, index) => {
    const amount = Math.min(candidate.implied_value_usd, previous - 1);
    if (amount < 1) throw new Error('Insufficient whole-dollar resolution for the ranking');
    previous = amount;
    return { ...candidate, rank: index + 1, implied_value_usd: amount };
  });
}

const rows = rankCandidates(snapshot.protocols);
mkdirSync(out, { recursive: true });
const board = { as_of: snapshot.as_of, peers: calibration.market.count, examined: snapshot.protocols.length, rows };
writeFileSync(join(out, 'board.json'), JSON.stringify(board) + '\n');
writeFileSync(join(out, 'data.js'), 'window.FIELD_DATA=' + JSON.stringify(board) + ';\n');
for (const directory of ['dashboard', 'screenshots']) {
  cpSync(join(root, directory), join(out, directory), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65536 }));
