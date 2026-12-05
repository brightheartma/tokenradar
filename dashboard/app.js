'use strict';
const board = window.FIELD_DATA;
const byId = id => document.getElementById(id);
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const dollars = value => '$' + compact.format(value);
const changeLabel = value => value == null ? 'Unreported' : (value > 0 ? '+' : '') + value.toFixed(1) + '%';

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function metricCard(title, value) {
  const wrapper = element('div');
  wrapper.append(element('label', title), element('strong', value, 'num'));
  return wrapper;
}

const watchCount = board.rows.filter(row => row.watch).length;
byId('stamp').textContent = 'SNAPSHOT  /  ' + board.as_of + ' UTC';
byId('summary').replaceChildren(
  metricCard('Ranked', board.rows.length),
  metricCard('Watchlist', watchCount),
  metricCard('Discovery', board.rows.length - watchCount)
);
const categories = Array.from(new Set(board.rows.map(row => row.category))).sort();
for (const item of ['All sectors', ...categories]) byId('category').add(new Option(item, item));

function matchedRows() {
  const words = byId('query').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const category = byId('category').value;
  const scope = byId('scope').value;
  const matches = board.rows.filter(row => {
    if (category !== 'All sectors' && row.category !== category) return false;
    if (scope === 'Watchlist' && !row.watch) return false;
    if (scope === 'Discovery' && row.watch) return false;
    const fields = [row.name, row.slug, row.category, ...row.chains].join(' ').toLowerCase();
    return words.every(word => fields.includes(word));
  });
  const sortMode = byId('order').selectedIndex;
  if (sortMode === 1) matches.sort((a, b) => b.tvl - a.tvl);
  if (sortMode === 2) matches.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity));
  if (sortMode === 3) matches.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return matches;
}

function tableRow(row) {
  const tr = element('tr');
  const subject = element('td');
  const link = element('a', row.name);
  link.href = '#' + encodeURIComponent(row.slug);
  const segment = row.watch ? 'Watchlist' : 'Discovery';
  subject.append(link, element('small', (row.chains[0] || 'Unreported') + ' · ' + segment));
  const valueCell = element('td');
  valueCell.append(element('b', dollars(row.implied_value_usd)));
  tr.append(
    element('td', String(row.rank).padStart(3, '0')),
    subject, element('td', row.category), element('td', dollars(row.tvl)),
    element('td', changeLabel(row.change), row.change < 0 ? 'down' : 'up'),
    valueCell, element('td', '↗')
  );
  return tr;
}

// Keep scale fixed across filters so that points stay comparable after narrowing the table.
function logAxis(values, start, end) {
  const low = Math.floor(Math.log10(Math.min(...values)));
  const high = Math.max(low + 1, Math.ceil(Math.log10(Math.max(...values))));
  const at = power => start + (power - low) / (high - low) * (end - start);
  const ticks = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  return { at, ticks };
}

function drawMap(rows) {
  const canvas = byId('plot');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const x = logAxis(board.rows.map(row => row.tvl), 55, width - 30);
  const y = logAxis(board.rows.map(row => row.implied_value_usd), height - 30, 12);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#cfdfd6';
  ctx.strokeStyle = '#436067';
  for (const power of y.ticks) {
    const top = y.at(power);
    ctx.fillText(dollars(10 ** power), 0, top + 3);
    ctx.beginPath();
    ctx.moveTo(48, top);
    ctx.lineTo(width - 15, top);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  for (const power of x.ticks) ctx.fillText(dollars(10 ** power), x.at(power), height - 8);
  for (const row of rows) {
    ctx.fillStyle = row.watch ? '#c7ed92' : '#8ebcc0';
    ctx.beginPath();
    ctx.arc(x.at(Math.log10(row.tvl)), y.at(Math.log10(row.implied_value_usd)), row.watch ? 4 : 3, 0, 2 * Math.PI);
    ctx.fill();
  }
  canvas.setAttribute('aria-label', 'TVL on horizontal axis and implied value on vertical axis for ' + rows.length + ' matching protocols');
}

function directory() {
  const rows = matchedRows();
  const body = byId('list');
  body.replaceChildren(...rows.map(tableRow));
  if (!rows.length) {
    const empty = element('td', 'No matching protocols. Adjust a filter or search term.', 'empty');
    empty.colSpan = 7;
    body.insertRow().append(empty);
  }
  byId('matches').textContent = [rows.length + ' of ' + board.rows.length + ' protocols', byId('scope').value, byId('category').value].join('  /  ');
  drawMap(rows);
}

function article(section, heading) {
  const paper = element('article', undefined, 'paper');
  paper.append(element('label', section), element('h2', heading));
  return paper;
}

function valuation(row) {
  const paper = article('VALUATION', 'How the estimate works');
  const ledger = element('div', undefined, 'ledger');
  const factors = [
    ['Sector comparables', row.peers + ' / ' + board.peers + ' total'],
    ['Blended market cap / TVL', row.multiple.toFixed(3) + '×'],
    ['7-day growth adjustment', row.growth.toFixed(3) + '×'],
    ['Tracking history adjustment', row.history.toFixed(3) + '×'],
    ['Peer quartile scenarios', dollars(row.low_usd) + ' – ' + dollars(row.high_usd)]
  ];
  for (const [key, value] of factors) {
    const line = element('div');
    line.append(element('span', key), element('b', value));
    ledger.append(line);
  }
  const support = row.peers
    ? 'Sector multiples are blended with the full market using eight prior observations.'
    : 'No priced peers in this sector. This estimate uses the full market.';
  paper.append(ledger, element('p', support + ' TVL × median multiple × both adjustments gives the central estimate. The range substitutes the peer quartiles.', 'note'));
  return paper;
}

function detail(row) {
  const section = byId('detail');
  const back = element('a', '← Protocol directory', 'back');
  back.href = '#';
  const segment = row.watch ? 'WATCHLIST' : 'DISCOVERY';
  const kicker = element('div', 'FIELD NOTE / RANK ' + row.rank + ' / ' + segment, 'kicker');
  const chainNames = row.chains.join(' / ') || 'Unreported chain';
  const facts = element('div', undefined, 'facts');
  facts.append(
    metricCard('Implied market cap', dollars(row.implied_value_usd)),
    metricCard('Locked value', dollars(row.tvl)),
    metricCard('TVL · 7 days', changeLabel(row.change)),
    metricCard('Tracking history', row.days == null ? 'Unknown' : row.days + ' days')
  );
  const plan = article('PARTICIPATION', 'Field plan');
  const steps = element('ol');
  for (const step of row.farm_steps) steps.append(element('li', step));
  plan.append(steps);
  const columns = element('div', undefined, 'detailgrid');
  columns.append(plan, valuation(row));
  section.replaceChildren(
    back, kicker, element('h1', row.name),
    element('p', row.category + '　·　' + chainNames),
    facts, columns,
    element('p', 'The sealed snapshot records no token here. Values are conditional on a launch. Participation terms and rewards are unverified.', 'note')
  );
}

function route() {
  const row = board.rows.find(candidate => '#' + encodeURIComponent(candidate.slug) === location.hash);
  byId('overview').hidden = Boolean(row);
  byId('detail').hidden = !row;
  if (row) detail(row);
  else directory();
  window.scrollTo(0, 0);
}

for (const id of ['scope', 'category', 'order']) byId(id).addEventListener('change', directory);
byId('query').addEventListener('input', directory);
window.addEventListener('resize', () => {
  if (!byId('overview').hidden) drawMap(matchedRows());
});
window.addEventListener('hashchange', route);
route();
