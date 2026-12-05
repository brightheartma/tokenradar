'use strict';
const board=window.FIELD_DATA, rows=board.rows, byId=id=>document.getElementById(id);
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const pct=n=>(n*100).toFixed(1)+'%';
const metric=(name,value,note)=>'<div class="metric"><small>'+name+'</small><strong>'+value+'</strong><em>'+note+'</em></div>';
const line=(name,value)=>'<div class="modline"><span>'+name+'</span><b>'+value+'</b></div>';
const badge=v=>'<span class="badge '+v+'">'+v+'</span>';
const totals=Object.values(board.ledger).reduce((a,b)=>a+b,0);
const ordered=rows.every((r,i)=>r.rank===i+1 && (!i||r.implied_value_usd<=rows[i-1].implied_value_usd));
const v=board.value,o=board.odds;
byId('stamp').textContent='SEALED SNAPSHOT  /  '+board.as_of;
byId('metrics').innerHTML=metric('HOLDOUT MISS',Math.exp(v.loss).toFixed(2)+'×','Flat baseline '+Math.exp(v.base).toFixed(2)+'×')+
  metric('RANGE COVERAGE',pct(v.coverage),'80% target · '+v.n+' priced holdouts')+
  metric('PROXY BRIER',o.loss.toFixed(3),'Base rate '+o.base.toFixed(3)+' · lower is better')+
  metric('FARM VERDICT',rows.filter(r=>r.verdict==='FARM').length+' / '+rows.length,'Default net ≥ $15 per hour')+
  metric('WATCHLIST',board.covered+' / '+board.watchCount,(rows.length-board.covered)+' early discoveries');
const colors=['#397452','#97ac78','#d1ab6e','#8e9d99','#b7c2c8'];
const buckets=Object.entries(board.ledger);
byId('ledger').innerHTML='<div class="bar">'+buckets.map(([,n],i)=>'<i style="width:'+n/totals*100+'%;background:'+colors[i]+'"></i>').join('')+'</div><div class="ledgerkey">'+buckets.map(([k,n],i)=>'<span><i class="dot" style="background:'+colors[i]+'"></i>'+k+' '+n+'</span>').join('')+'</div><div class="check">'+(totals===board.examined&&ordered&&board.ledger.Ranked===rows.length?'✓ ':'Check failed · ')+totals+'/'+board.examined+' accounted · '+board.excludedOnBoard+' banned forms ranked · ranks 1–'+rows.length+' · Σ '+rows.reduce((s,r)=>s+r.rank,0)+'</div><p class="note">Products include bridges, liquid staking, wrapped assets and custody. Related flags likely token families. Parent IDs are unavailable.</p>';
byId('model').innerHTML=line('Launch value · '+board.priced+' priced peers',v.terms.join(' + ')||'constant')+
  line('Token record · '+board.oddsN+' peers',o.terms.join(' + ')||'base rate')+
  '<p class="note">Terms must improve leave-one-out and earlier-listing folds. Scores above use untouched newer cohorts ('+v.n+' value / '+o.n+' proxy). One snapshot measures token records, not future launch frequency.</p>';
const scopes=['All','Farm','Watchlist','Early'];
let scope='All';
function renderBoard(){
  const q=byId('search').value.trim().toLowerCase(), sort=byId('sort').value;
  const selected=rows.filter(r=>(scope==='All'||scope==='Farm'&&r.verdict==='FARM'||scope==='Watchlist'&&r.watch||scope==='Early'&&!r.watch) &&
    [r.name,r.category,...r.chains].join(' ').toLowerCase().includes(q));
  selected.sort((a,b)=>sort==='rank'?a.rank-b.rank:b[sort]-a[sort]||a.rank-b.rank);
  byId('count').textContent=selected.length+' of '+rows.length+' protocols';
  byId('filters').innerHTML=scopes.map(s=>'<button aria-pressed="'+(s===scope)+'">'+s+'</button>').join('');
  byId('list').innerHTML=selected.map(r=>'<tr><td>'+r.rank+'</td><td><a href="#'+encodeURIComponent(r.slug)+'"><b>'+safe(r.name)+' ↗</b></a><small>'+safe(r.category)+' · '+(r.watch?'Watchlist':'Early')+'</small></td><td>'+money(r.tvl)+'</td><td>'+pct(r.odds)+'</td><td>'+money(r.launch)+'</td><td><b>'+money(r.implied_value_usd)+'</b><small>'+money(r.low)+'–'+money(r.high)+'</small></td><td>'+badge(r.verdict)+'</td><td class="'+(r.net>=0?'pos':'neg')+'">'+usd(r.hourly)+'</td></tr>').join('')||'<tr><td colspan="8">No matching protocols.</td></tr>';
}
byId('filters').onclick=e=>{if(e.target.tagName==='BUTTON'){scope=e.target.textContent;renderBoard();}};
byId('search').oninput=byId('sort').onchange=renderBoard;
function select(id,options,current,label){
  return '<label>'+label+' <select id="'+id+'">'+options.map(([n,s])=>'<option value="'+n+'" '+(n===current?'selected':'')+'>'+s+'</option>').join('')+'</select></label>';
}
function detail(r){
  const recomputed=Math.round(r.launch*r.odds);
  byId('detail').innerHTML='<a class="back" href="#">← Protocol board</a><div><small>PROTOCOL FILE &nbsp; / &nbsp; RANK '+r.rank+' OF '+rows.length+'</small><h1>'+safe(r.name)+'<span>.</span></h1><p class="heroMeta">'+safe(r.category)+' · '+safe(r.chains.slice(0,4).join(' / '))+(r.chains.length>4?' +'+(r.chains.length-4):'')+' · '+(r.days===null?'Unknown listing age':r.days+' days tracked')+' · '+(r.change===null?'7d unreported':r.change.toFixed(1)+'% TVL in 7d')+'</p></div>'+
  '<div class="detailgrid"><div><article class="card"><h2>Valuation bridge</h2>'+line('Snapshot TVL',money(r.tvl))+line('Peer estimate if launched',money(r.launch))+line('Token-record proxy',pct(r.odds))+line('Odds-adjusted implied value',money(r.implied_value_usd))+line('Peer residual range',money(r.low)+' – '+money(r.high))+'<p class="math">round(launch × proxy) = $'+recomputed.toLocaleString('en-US')+'</p><p class="check">'+(recomputed===r.implied_value_usd?'✓ Matches board.json':'Value mismatch')+'</p></article>'+
  '<article class="card"><h2>Nearest priced peers</h2>'+r.nearest.map(p=>line(safe(p.name)+' · '+safe(p.category),money(p.cap))).join('')+'<p class="note">Market cap shown. Distance uses absolute log TVL difference plus 2 for a different sector.</p></article>'+
  '<article class="card"><h2>Participation scenario</h2><div class="scenarios">'+select('deposit',[[250,'$250'],[1000,'$1k'],[5000,'$5k']],1000,'Stake')+select('drop',[[.01,'1%'],[.05,'5%'],[.1,'10%']],.05,'Drop')+select('days',[[30,'30d'],[90,'90d'],[180,'180d']],90,'Hold')+'</div><div id="scenario"></div></article></div>'+
  '<article class="card"><h2>Field plan &nbsp;'+badge(r.verdict)+'</h2><p class="note">Default case · $1,000 principal · 90 days · allowances per step</p><ol class="plan">'+r.farm_steps.map(s=>{const [t,c,...body]=s.split(' · ');return '<li><b>'+safe(t+' / '+c)+'</b><span>'+safe(body.join(' · '))+'</span></li>';}).join('')+'</ol></article></div>';
  function scenario(){
    const d=+byId('deposit').value,h=+byId('days').value,f=+byId('drop').value;
    const gross=r.implied_value_usd*f*d/(r.tvl+d),carry=d*.04*h/365,net=gross-r.fees-carry;
    const hours=r.hours+(Math.ceil(h/30)-3)*3/60;
    byId('scenario').innerHTML=line('Pro-rata gross',usd(gross))+line('Fees + 4% annual carry',usd(r.fees)+' + '+usd(carry))+line('Net / active hour',usd(net)+' / '+usd(net/hours))+
    '<p class="note">Assumes one drop during the hold and eligibility proportional to deposit / (TVL + deposit). No drop yields '+usd(-r.fees-carry)+'. Asset loss and slippage excluded.</p>';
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
