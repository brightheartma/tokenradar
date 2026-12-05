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
function fitExample(row) {
  const title=safe(row.name);
  const days=row.days===null?'tracking age missing':row.days+' days tracked';
  return `<div><small>RANK ${row.rank} · SNAPSHOT INPUTS</small><strong>${title}</strong>
    <span>${money(row.tvl)} TVL · ${signed(row.change)} in 7d · ${days}</span></div>
    <div><small>CONDITIONAL TOKEN CAP</small><strong>${money(row.launch)}</strong>
    <span>TVL, 7d growth, chain count</span></div>
    <div><small>× TOKEN-RECORD PROXY</small><strong>${pct(row.odds)}</strong>
    <span>Growth, tracking age, sector and size</span></div>
    <div><small>= IMPLIED CAP</small><strong>${money(row.implied_value_usd)}</strong>
    <span>Peer range ${money(row.low)}–${money(row.high)}</span></div>`;
}
byId('fit-example').innerHTML=fitExample(highestCap);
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
const capError=n=>Math.exp(n).toFixed(2)+'×';
const band='÷'+Math.exp(-v.lo).toFixed(1)+' to ×'+Math.exp(v.hi).toFixed(1);
const scoreLabels={size:'TVL',growth:'7d growth',age:'Tracked age',reach:'Chains',peers:'Peers',sectorSize:'Sector-relative TVL',sizeBend:'Above-median TVL slope',sector:'Sector',network:'First listed network'};
byId('model').innerHTML=`<p class="selfcheck"><b>${capError(v.loss)}</b> cap error vs ${capError(v.base)} flat ·
  <b>${Math.round(v.n*v.coverage)}/${v.n}</b> (${pct(v.coverage)}) inside ${band}</p>
  <p class="note">80% target · reused dated cohort. Undated cross-check: ${v.undated.hits}/${v.undated.n} inside,
  ${capError(v.undated.loss)} error vs ${capError(v.undated.base)} flat.</p>
  <details><summary>Retained terms and two earlier tests</summary><p>Cap uses TVL, growth and chain count.
  The token-record proxy uses growth, age, size/sector peers and relative TVL within sector.
  Its Brier score is ${o.loss.toFixed(3)} vs ${o.base.toFixed(3)} flat. Listing dates order the tests.
  Future launch dates are unavailable. The undated check trains only on dated peers.
  The median-size TVL bend failed the two-fold retention rule. The range holds the proxy fixed and uses outer equal-tail bounds from the two earlier cohorts.</p></details>`;
function foldTable(model, title, format) {
  const stages = [{term:'Flat baseline', scores:model.baseline}, ...model.trials];
  const body = stages.map(stage => `<tr><td>${scoreLabels[stage.term] || stage.term}${stage.kept===false?' (excluded)':''}</td>
    ${stage.scores.map(score=>'<td>'+format(score)+'</td>').join('')}</tr>`).join('');
  return `<table class="folds"><caption>${title} · lower is better</caption><thead><tr>
    <th>Added term</th><th>Earlier (${model.foldN[0]})</th><th>Later (${model.foldN[1]})</th>
    </tr></thead><tbody>${body}</tbody></table>`;
}
byId('model').querySelector('details').insertAdjacentHTML('beforeend',
  foldTable(v, 'Cap error', n=>Math.exp(n).toFixed(3)+'×') +
  foldTable(o, 'Token-record Brier', n=>n.toFixed(4)));
const scopes=['All','Farm','Watchlist','Early'];
let scope='All';
function renderBoard(){
  const q=byId('search').value.trim().toLowerCase(), sort=byId('sort').value;
  const selected=rows.filter(r=>(scope==='All'||scope==='Farm'&&r.verdict==='FARM'||scope==='Watchlist'&&r.watch||scope==='Early'&&!r.watch) &&
    [r.name,r.category,...r.chains].join(' ').toLowerCase().includes(q));
  selected.sort((a,b)=>sort==='rank'?a.rank-b.rank:b[sort]-a[sort]||a.rank-b.rank);
  const lens=scope==='Early'&&sort==='hourly';
  byId('overview').classList.toggle('lens',lens);
  byId('sensitivity').hidden=!lens;
  if(lens){
    byId('sensitivity').innerHTML='<div class="lenshead"><h2>How far can the cap fall at a 5% pool?</h2><span>Rank 1 '+safe(highestCap.name)+' · '+highestCap.verdict+' · '+usd(highestCap.halfNet)+' at half pool</span></div><div class="stressgrid">'+selected.slice(0,3).map(r=>
      '<article><small>IMPLIED RANK '+r.rank+' / '+rows.length+'</small><h3>'+safe(r.name)+'</h3>'+
      line('5% pool · '+r.verdict,usd(r.net)+' net')+line('Cap needed for FARM',money(r.requiredImpliedCap))+
      line('2.5% pool · '+r.halfVerdict,usd(r.halfNet)+' net')+'<p class="note">'+(r.capHeadroom>=0?pct(r.capHeadroom)+' cap decline to FARM hurdle':pct(-r.capHeadroom)+' cap rise needed for FARM')+'</p></article>').join('')+'</div>';
  }
  byId('boardtitle').textContent=scope==='Early'&&sort==='hourly'?'Early discoveries by wallet return':'Protocol board';
  byId('count').textContent=selected.length+' of '+rows.length+' protocols';
  byId('filters').innerHTML=scopes.map(s=>'<button aria-pressed="'+(s===scope)+'">'+s+'</button>').join('');
  byId('list').innerHTML=selected.map(r=>'<tr><td>'+r.rank+'</td><td><a href="#'+encodeURIComponent(r.slug)+'"><b>'+safe(r.name)+' ↗</b></a><small>'+safe(r.category)+' · '+(r.watch?'Watchlist':'Early')+'</small></td><td>'+money(r.tvl)+'<small>'+signed(r.change)+'</small></td><td>'+pct(r.odds)+'<small>'+(r.days===null?'age unknown':r.days+' days')+'</small></td><td>'+money(r.launch)+'</td><td><b>'+money(r.implied_value_usd)+'</b><small>'+money(r.low)+'–'+money(r.high)+'</small></td><td>'+badge(r.verdict)+'</td><td>'+usd(r.gross)+'<small>cost '+usd(costs(r))+'</small></td><td class="'+(r.net>=0?'pos':'neg')+'">'+usd(r.hourly)+'</td></tr>').join('')||'<tr><td colspan="9">No matching protocols.</td></tr>';
}
byId('filters').onclick=e=>{if(e.target.tagName==='BUTTON'){scope=e.target.textContent;renderBoard();}};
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
function capTest(r){
  const margin=r.capHeadroom>=0
    ? 'The estimate can fall '+pct(r.capHeadroom)+' before the FARM hurdle fails.'
    : 'The current estimate would need to rise '+pct(-r.capHeadroom)+' to reach FARM.';
  return '<div class="captest"><b>'+money(r.requiredImpliedCap)+' required for FARM</b><span>'+margin+
    ' At the low end of the peer range, '+board.farmsAtLowCap+'/'+board.farmCount+' current FARMs qualify.</span></div>';
}
function detail(r){
  const recomputed=Math.round(r.launch*r.odds);
  byId('detail').innerHTML='<a class="back" href="#">← Protocol board</a><div><small>PROTOCOL FILE &nbsp; / &nbsp; RANK '+r.rank+' OF '+rows.length+'</small><h1>'+safe(r.name)+'<span>.</span></h1><p class="heroMeta">'+safe(r.category)+' · '+money(r.tvl)+' TVL · '+r.chains.length+(r.chains.length===1?' network · ':' networks · ')+safe(r.chains.slice(0,4).join(' / '))+(r.chains.length>4?' +'+(r.chains.length-4):'')+' · '+(r.days===null?'Unknown listing age':r.days+' days tracked')+' · '+(r.change===null?'7d unreported':r.change.toFixed(1)+'% TVL in 7d')+'</p></div>'+
  '<div class="detailgrid"><div><article class="card"><h2>Valuation bridge</h2>'+line('Peer estimate if launched',money(r.launch))+traceLine(r.capFit,'cap')+line('Token-record proxy',pct(r.odds))+traceLine(r.proxyFit,'proxy')+line('Odds-adjusted implied value',money(r.implied_value_usd))+line('Peer residual range',money(r.low)+' – '+money(r.high))+ '<p class="check">'+(recomputed===r.implied_value_usd?'✓ Cap × proxy matches board.json':'Value mismatch')+'</p></article>'+
  '<article class="card"><h2>Nearest priced peers</h2>'+r.nearest.map(p=>line(safe(p.name)+' · '+safe(p.category),money(p.tvl)+' / '+money(p.cap))).join('')+'<p class="note">TVL / observed token cap. Distance uses absolute log TVL difference plus 2 for a different sector.</p></article>'+
  '<article class="card"><h2>Participation scenario</h2><div class="scenarios">'+select('deposit',[[250,'$250'],[1000,'$1k'],[5000,'$5k']],1000,'Stake')+select('drop',[[.01,'1%'],[.05,'5%'],[.1,'10%']],.05,'Drop')+select('days',[[30,'30d'],[90,'90d'],[180,'180d']],90,'Hold')+'</div><div id="scenario"></div></article></div>'+
  '<article class="card"><h2>Field plan &nbsp;'+badge(r.verdict)+'</h2><p class="note">Default plan · $1,000 principal · 90 days · 50 active minutes · fees are allowances</p><p class="plancompare">'+safe(r.name)+' '+usd(r.net)+' net · '+safe(highestCap.name)+' (rank 1) '+usd(highestCap.net)+' · same wallet</p>'+capTest(r)+'<ol class="plan">'+r.farm_steps.map(s=>{const [t,c,...body]=s.split(' · ');return '<li><b>'+safe(t+' / '+c)+'</b><span>'+safe(body.join(' · '))+'</span></li>';}).join('')+'</ol></article></div>';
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
      line('Break-even pool / cap needed for FARM', pct(wallet.breakEven)+' / '+money(wallet.requiredImpliedCap)),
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
