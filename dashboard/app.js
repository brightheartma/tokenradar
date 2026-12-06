'use strict';
const board=window.FIELD_DATA, rows=board.rows, byId=id=>document.getElementById(id);
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const pct=n=>(n*100).toFixed(1)+'%';
const line=(name,value)=>'<div class="modline"><span>'+name+'</span><b>'+value+'</b></div>';
const badge=v=>'<span class="badge '+v+'">'+v+'</span>';
const totals=Object.values(board.ledger).reduce((a,b)=>a+b,0);
const v=board.value,o=board.odds;
byId('stamp').textContent='SEALED SNAPSHOT  /  '+board.as_of;
const costs=r=>r.fees+r.carry;
const signed=n=>n===null?'7d missing':(n>=0?'+':'')+n.toFixed(1)+'%';
byId('intro').textContent='Implied cap = peer cap × token-record proxy. TVL, weekly growth and tracking age come from the sealed snapshot.';
const highestCap = rows[0];
const highestReturn = rows.reduce((leader, row) => row.hourly > leader.hourly ? row : leader);
byId('budget').textContent = '$1,000 stake · 90 days · 5% distribution pool · 4% annual carry';
function leaderCard(row, title) {
  const direction = row.net >= 0 ? 'gain' : 'loss';
  return `<article class="leader">
    <div><small>${title} · RANK ${row.rank}</small>
      <h3><a href="#${encodeURIComponent(row.slug)}">${safe(row.name)} ↗</a> ${badge(row.verdict)}</h3>
      <p>${money(row.implied_value_usd)} implied cap · break-even pool <b>${pct(row.breakEven)}</b></p>
    </div>
    <div class="outcome"><strong>${usd(row.net)}</strong>
      <span>90-day net ${direction}</span>
      <p>${usd(row.gross)} gross − ${usd(costs(row))} cost</p>
    </div></article>`;
}
byId('leaders').innerHTML = leaderCard(highestCap, 'HIGHEST IMPLIED CAP') +
  leaderCard(highestReturn, 'HIGHEST NET PER HOUR');
const colors=['#397452','#97ac78','#d1ab6e','#8e9d99','#b7c2c8'];
const buckets=Object.entries(board.ledger);
const laneNotes={
  Ranked:'No token recorded in the snapshot. Includes the qualifying watchlist and early candidates.',
  Recorded:'Token symbol, price-service ID or market cap is present.',
  Products:'Bridges, custodial or staking products and other wrapped exposures. Product screening takes precedence over a token record.',
  Related:'Possible token-family, vault or versioned product, set aside conservatively.',
  Unresolved:'Above the watchlist floor without a qualifying watchlist record. Parent IDs are unavailable.'
};
byId('ledger').innerHTML='<div class="bar">'+buckets.map(([,n],i)=>'<i style="width:'+n/totals*100+'%;background:'+colors[i]+'"></i>').join('')+'</div><div class="ledgerkey">'+buckets.map(([k,n],i)=>'<span><i class="dot" style="background:'+colors[i]+'"></i>'+k+' '+n+'</span>').join('')+'</div><details><summary>'+totals+'/'+board.examined+' accounted · '+board.covered+'/'+board.watchCount+' watchlist · inspect names</summary><div class="inventory">'+buckets.map(([k,n])=>'<details><summary>'+k+' · '+n+'</summary><p>'+laneNotes[k]+'</p>'+board.inventory.filter(p=>p.lane===k).map(p=>safe(p.name)).join(' · ')+'</details>').join('')+'</div></details>';
const pendingExample = board.review.find(row => row.atFloor && row.lane === 'Unresolved');
if (pendingExample) {
  const note = document.createElement('p');
  note.className = 'note';
  note.id = 'ledger-example';
  note.textContent = 'Under review · ' + pendingExample.name + ' (' + money(pendingExample.tvl) + ' TVL) · Off watchlist above ' +
    money(board.reviewFloor) + '. Parent implied, own token unverified.';
  byId('ledger').append(note);
}
const capError=n=>Math.exp(n).toFixed(2)+'×';
const band='÷'+Math.exp(-v.lo).toFixed(0)+' to ×'+Math.exp(v.hi).toFixed(0);
const scoreLabels={size:'TVL',growth:'7d growth',age:'Tracked age',reach:'Chains',peers:'Peers',sectorSize:'Sector-relative TVL'};
byId('model').innerHTML=`<p class="selfcheck"><b>${capError(v.loss)}</b> cap error vs ${capError(v.base)} flat ·
  <b>${Math.round(v.n*v.coverage)}/${v.n}</b> inside ${band}</p>
  <p class="note">80% target · reused dated cohort. Undated cross-check: ${v.undated.hits}/${v.undated.n} inside,
  ${capError(v.undated.loss)} error vs ${capError(v.undated.base)} flat.</p>
  <details><summary>Retained terms and two earlier tests</summary><p>Cap uses TVL, growth and chain count.
  The token-record proxy uses growth, age, size/sector peers and relative TVL within sector.
  Its Brier score is ${o.loss.toFixed(3)} vs ${o.base.toFixed(3)} flat. Listing dates order the tests.
  Future launch dates are unavailable. The undated check trains only on dated peers.
  The range holds the proxy fixed and uses outer equal-tail bounds from the two earlier cohorts.</p></details>`;
function foldTable(model, title, format) {
  const stages = [{term:'Flat baseline', scores:model.baseline}, ...model.accepted];
  const body = stages.map(stage => `<tr><td>${scoreLabels[stage.term] || stage.term}</td>
    ${stage.scores.map(score=>'<td>'+format(score)+'</td>').join('')}</tr>`).join('');
  return `<table class="folds"><caption>${title} · lower is better</caption><thead><tr>
    <th>Added term</th><th>Earlier (${model.foldN[0]})</th><th>Later (${model.foldN[1]})</th>
    </tr></thead><tbody>${body}</tbody></table>`;
}
byId('model').querySelector('details').insertAdjacentHTML('beforeend',
  foldTable(v, 'Cap error', n=>Math.exp(n).toFixed(3)+'×') +
  foldTable(o, 'Token-record Brier', n=>n.toFixed(4)));
const reviewRows = board.review;
const reviewScope = 'Needs review';
const scopes = ['All','Farm','Watchlist','Early',reviewScope];
const matchesSearch = (r, query) => [r.name,r.slug,r.category,...r.chains].join(' ').toLowerCase().includes(query);
function reviewCard(r) {
  const reason = r.atFloor
    ? 'Passes the published name and category checks and meets the '+money(board.reviewFloor)+' floor, but is absent from the official watchlist. The rules imply a parent record. The snapshot omits its identity. An independent token launch is unverified.'
    : 'Below the '+money(board.reviewFloor)+' watchlist floor. '+r.trigger+' Independent token ownership needs verification.';
  return `<article class="review-card"><div class="review-protocol"><h3>${safe(r.name)}</h3>
    <p>${safe(r.category)} · ${safe(r.chains.join(' / '))}</p><b>${money(r.tvl)} TVL</b></div>
    <div><small>WHY OUTSIDE THE RANKING</small><p>${safe(reason)}</p>
    ${r.atFloor && r.trigger ? '<p>'+safe(r.trigger)+'</p>' : ''}</div>
    <div><small>TOKEN RECORD</small><p>Symbol and token ID both absent.</p>
    <p class="review-policy">Valuation and farm verdict withheld.</p></div></article>`;
}
function renderReview(query, rankedCount) {
  const reviewOnly = scope === reviewScope;
  const results = (reviewOnly || (scope === 'All' && query))
    ? reviewRows.filter(r => matchesSearch(r,query)) : [];
  const panel = byId('review');
  byId('overview').classList.toggle('review-only',reviewOnly);
  // Keep ranked matches first when a broad search returns both kinds of record.
  if (scope === 'All' && rankedCount) byId('ranked-table').after(panel);
  else byId('ranked-table').before(panel);
  panel.hidden = !reviewOnly && !results.length;
  byId('ranked-table').hidden = reviewOnly || (!!results.length && !rankedCount);
  byId('sort').hidden = reviewOnly;
  if (panel.hidden) return;
  if (reviewOnly) byId('boardtitle').textContent = 'Review queue';
  panel.innerHTML = `<div class="review-head"><h2 id="review-title">Pending verification</h2>
    <span>By TVL · ${reviewRows.filter(r=>r.atFloor).length} at or above ${money(board.reviewFloor)} · ${reviewRows.filter(r=>!r.atFloor).length} below</span></div>`+
    (results.length ? results.map(reviewCard).join('') : '<p class="review-empty">No review records match this search.</p>');
  byId('count').textContent = reviewOnly ? results.length+' of '+reviewRows.length+' review records' :
    rankedCount+' ranked · '+results.length+' pending verification';
}
function poolComparison(projects) {
  if (!projects.length) return '<h2>Pool comparison</h2><p>No matching early projects.</p>';
  const positive = projects.filter(r => r.halfNet > 0).length;
  const farms = projects.filter(r => r.halfVerdict === 'FARM').length;
  const count = projects.length;
  const positiveText = count === 3 && positive === 3 ? 'all three have positive net earnings' :
    positive + ' of ' + count + ' have positive net earnings';
  const farmText = farms === 0 ? 'No project meets' : farms + ' of ' + count + ' projects meet';
  const signedNet = n => (n > 0 ? '+' : '') + usd(n);
  const base = projects.map(r => safe(r.name) + ' <b>' + signedNet(r.net) + '</b>').join(' <span>·</span> ');
  return `<h2>When the distribution pool halves</h2>
    <p class="pool-base"><strong>5% pool · original net</strong> ${base}</p>
    <section class="half-results"><h3>2.5% pool · after fees and carry</h3>
    <p>At the smaller pool, ${positiveText}. <strong>${farmText} the $15 per active hour FARM threshold.</strong></p>
    <div class="scroll"><table class="pool-comparison" aria-label="Results at the smaller 2.5% pool">
    <thead><tr><th scope="col">Early project</th><th scope="col">Net at 2.5%</th><th scope="col">Verdict at 2.5%</th><th scope="col">Net / active hour</th><th scope="col">Qualifies for FARM?</th></tr></thead>
    <tbody>${projects.map(r => `<tr><th scope="row">${safe(r.name)}</th><td><b>${signedNet(r.halfNet)}</b></td>
      <td>${badge(r.halfVerdict)}</td><td>${usd(r.halfNet / r.hours)}/hr</td>
      <td>${r.halfVerdict === 'FARM' ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody>
    </table></div></section><p class="pool-foot">$1,000 for 90 days · Rank 1 ${safe(highestCap.name)} returns ${usd(highestCap.halfNet)} at the half pool (${highestCap.halfVerdict}).</p>`;
}
let scope='All';
function renderBoard(){
  const q=byId('search').value.trim().toLowerCase(), sort=byId('sort').value;
  const selected=rows.filter(r=>(scope==='All'||scope==='Farm'&&r.verdict==='FARM'||scope==='Watchlist'&&r.watch||scope==='Early'&&!r.watch) &&
    matchesSearch(r,q));
  selected.sort((a,b)=>sort==='rank'?a.rank-b.rank:b[sort]-a[sort]||a.rank-b.rank);
  const lens=scope==='Early'&&sort==='hourly';
  byId('overview').classList.toggle('lens',lens);
  byId('sensitivity').hidden=!lens;
  if (lens) byId('sensitivity').innerHTML = poolComparison(selected.slice(0,3));
  byId('boardtitle').textContent=lens?'Early discoveries by wallet return · 5% base pool':'Protocol board';
  byId('count').textContent=selected.length+' of '+rows.length+' protocols';
  byId('filters').innerHTML=scopes.map(s=>'<button data-scope="'+s+'" aria-pressed="'+(s===scope)+'">'+
    (s===reviewScope ? s+' · '+reviewRows.length : s)+'</button>').join('');
  byId('list').innerHTML=selected.map(r=>'<tr><td>'+r.rank+'</td><td><a href="#'+encodeURIComponent(r.slug)+'"><b>'+safe(r.name)+' ↗</b></a><small>'+safe(r.category)+' · '+(r.watch?'Watchlist':'Early')+'</small></td><td>'+money(r.tvl)+'<small>'+signed(r.change)+'</small></td><td>'+pct(r.odds)+'<small>'+(r.days===null?'age unknown':r.days+' days')+'</small></td><td>'+money(r.launch)+'</td><td><b>'+money(r.implied_value_usd)+'</b><small>'+money(r.low)+'–'+money(r.high)+'</small></td><td>'+badge(r.verdict)+'</td><td>'+usd(r.gross)+'<small>cost '+usd(costs(r))+'</small></td><td class="'+(r.net>=0?'pos':'neg')+'">'+usd(r.hourly)+'</td></tr>').join('')||'<tr><td colspan="9">No matching protocols.</td></tr>';
  renderReview(q,selected.length);
}
byId('filters').onclick=e=>{if(e.target.tagName==='BUTTON'){scope=e.target.dataset.scope;renderBoard();}};
byId('search').oninput=byId('sort').onchange=renderBoard;
function select(id,options,current,label){
  return '<label>'+label+' <select id="'+id+'">'+options.map(([n,s])=>'<option value="'+n+'" '+(n===current?'selected':'')+'>'+s+'</option>').join('')+'</select></label>';
}
function traceLine(fit, kind) {
  const cap=kind==='cap';
  const start=cap?money(Math.exp(fit.base)):pct(fit.base);
  const pieces=fit.effects.map(({term,delta})=>{
    const adjustment=cap?'×'+Math.exp(delta).toFixed(2):(delta>=0?'+':'')+(100*delta).toFixed(1)+'pp';
    return scoreLabels[term]+' '+adjustment;
  });
  return '<p class="trace"><b>'+start+' base</b> · '+pieces.join(' · ')+(cap?'':' · bounded 1–99%')+'</p>';
}
function detail(r){
  const recomputed=Math.round(r.launch*r.odds);
  byId('detail').innerHTML='<a class="back" href="#">← Protocol board</a><div><small>PROTOCOL FILE &nbsp; / &nbsp; RANK '+r.rank+' OF '+rows.length+'</small><h1>'+safe(r.name)+'<span>.</span></h1><p class="heroMeta">'+safe(r.category)+' · '+safe(r.chains.slice(0,4).join(' / '))+(r.chains.length>4?' +'+(r.chains.length-4):'')+' · '+(r.days===null?'Unknown listing age':r.days+' days tracked')+' · '+(r.change===null?'7d unreported':r.change.toFixed(1)+'% TVL in 7d')+'</p></div>'+
  '<div class="detailgrid"><div><article class="card"><h2>Valuation bridge</h2>'+line('Peer estimate if launched',money(r.launch))+traceLine(r.capFit,'cap')+line('Token-record proxy',pct(r.odds))+traceLine(r.proxyFit,'proxy')+line('Odds-adjusted implied value',money(r.implied_value_usd))+line('Peer residual range',money(r.low)+' – '+money(r.high))+ '<p class="check">'+(recomputed===r.implied_value_usd?'✓ Cap × proxy matches board.json':'Value mismatch')+'</p></article>'+
  '<article class="card"><h2>Nearest priced peers</h2>'+r.nearest.map(p=>line(safe(p.name)+' · '+safe(p.category),money(p.tvl)+' / '+money(p.cap))).join('')+'<p class="note">TVL / observed token cap. Distance uses absolute log TVL difference plus 2 for a different sector.</p></article>'+
  '<article class="card"><h2>Participation scenario</h2><div class="scenarios">'+select('deposit',[[250,'$250'],[1000,'$1k'],[5000,'$5k']],1000,'Stake')+select('drop',[[.01,'1%'],[.05,'5%'],[.1,'10%']],.05,'Drop')+select('days',[[30,'30d'],[90,'90d'],[180,'180d']],90,'Hold')+'</div><div id="scenario"></div></article></div>'+
  '<article class="card"><h2>Field plan &nbsp;'+badge(r.verdict)+'</h2><p class="note">Default plan · $1,000 principal · 90 days · 50 active minutes · fees are allowances</p><p class="plancompare">'+safe(r.name)+' '+usd(r.net)+' net · '+safe(highestCap.name)+' (rank 1) '+usd(highestCap.net)+' · same wallet</p><ol class="plan">'+r.farm_steps.map(s=>{const [t,c,...body]=s.split(' · ');return '<li><b>'+safe(t+' / '+c)+'</b><span>'+safe(body.join(' · '))+'</span></li>';}).join('')+'</ol></article></div>';
  function scenario(){
    const deposit = Number(byId('deposit').value);
    const horizon = Number(byId('days').value);
    const drop = Number(byId('drop').value);
    const hours = r.hours + (Math.ceil(horizon / 30) - 3) * 3 / 60;
    const wallet = evaluateWallet({implied:r.implied_value_usd, tvl:r.tvl, fees:r.fees, hours, deposit, horizon, drop});
    byId('scenario').innerHTML = [
      line('Pro-rata gross', usd(wallet.gross)),
      line('Fees + carry', usd(r.fees)+' + '+usd(wallet.carry)),
      line('Net after costs', usd(wallet.net)),
      line('Net per active hour', usd(wallet.hourly)+' '+badge(wallet.verdict)),
      line('Break-even pool', pct(wallet.breakEven)),
      '<p class="note">Pool follows stake / (TVL + stake). With no distribution the loss is '+
        usd(wallet.costs)+', before asset losses or slippage.</p>'
    ].join('');

  }
  for(const id of ['deposit','drop','days'])byId(id).onchange=scenario;
  scenario();
}
function route(){
  const r=rows.find(p=>'#'+encodeURIComponent(p.slug)===location.hash);
  byId('overview').hidden=!!r;byId('detail').hidden=!r;
  if(r)detail(r);else renderBoard();
  window.scrollTo(0,0);
}
window.onhashchange=route;route();
// The zero line separates default scenarios with positive and negative net returns.
const canvas=byId('map'),ctx=canvas.getContext('2d');
const xs=rows.map(r=>Math.log10(r.implied_value_usd)),ys=rows.map(r=>r.hourly);
function axis(n,a,lo,hi){return lo+(n-Math.min(...a))/(Math.max(...a)-Math.min(...a)||1)*(hi-lo);}
const yPos=n=>axis(n,ys,138,12);
ctx.strokeStyle='#a7b8aa';ctx.beginPath();ctx.moveTo(55,yPos(0));ctx.lineTo(655,yPos(0));ctx.stroke();
ctx.fillStyle='#456353';ctx.font='19px monospace';ctx.fillText('$0/h',0,yPos(0)+6);
rows.forEach((r,i)=>{ctx.beginPath();ctx.fillStyle=r.hourly>0?'#457e40':'#839d98';ctx.arc(axis(xs[i],xs,65,650),yPos(r.hourly),4,0,Math.PI*2);ctx.fill();});
