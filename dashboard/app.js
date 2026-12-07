'use strict';
// Fieldwork launch radar. Reads window.FIELD_DATA (written by main.ts from the sealed snapshot) and
// renders board (#), protocol file (#slug), and side-by-side comparison (#compare=a,b,c) offline.
const board=window.FIELD_DATA, rows=board.rows, byId=id=>document.getElementById(id);
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const pct=n=>(n*100).toFixed(1)+'%';
const x2=n=>Math.exp(n).toFixed(2)+'×';
const line=(name,value)=>'<div class="modline"><span>'+name+'</span><b>'+value+'</b></div>';
const badge=v=>'<span class="badge '+v+'">'+v+'</span>';
const signed=n=>n===null?'7d missing':(n>=0?'+':'')+n.toFixed(1)+'%';
const costs=r=>r.fees+r.carry;
const totals=Object.values(board.ledger).reduce((a,b)=>a+b,0);
const v=board.value,o=board.odds,wf=v.wf,loo=v.loo,mult=v.multiple;
const bySlug=new Map(rows.map(r=>[r.slug,r]));
const rankOne=rows[0];
const parentCount=rows.filter(r=>r.tier==='Parent-grouped').length;
const earlyCount=rows.filter(r=>r.tier==='Early').length;
byId('stamp').textContent='SEALED SNAPSHOT  /  '+board.as_of;
byId('intro').textContent='Implied cap = peer cap × token-record proxy, fitted on '+board.priced+' priced protocols from snapshot TVL, 7-day growth and chain reach. '+rows.length+' pre-token protocols ranked; '+board.ledger.Recorded+' live tokens and '+(board.ledger.Products+board.ledger.Related)+' wrappers/bridges set aside.';

/* ---------- wallet scenario: one calculation shared with the build (wallet.js) ---------- */
const DEFAULT={deposit:1000,drop:.05,days:90};
const scene={...DEFAULT};
const hoursFor=(r,days)=>r.hours+(Math.ceil(days/30)-3)*3/60;
function priced(r,s=scene){
  if(s.deposit===DEFAULT.deposit&&s.drop===DEFAULT.drop&&s.days===DEFAULT.days)return r;
  const w=evaluateWallet({implied:r.implied_value_usd,tvl:r.tvl,fees:r.fees,hours:hoursFor(r,s.days),deposit:s.deposit,horizon:s.days,drop:s.drop});
  return {...r,...w};
}
const sceneLabel=()=>'$'+scene.deposit.toLocaleString('en-US')+' stake · '+scene.days+' days · '+(scene.drop*100)+'% pool · 4% carry';
byId('budget').textContent=sceneLabel();

/* ---------- cover: rank-1 SKIP against the best wallet return ---------- */
const highestReturn=rows.reduce((a,r)=>r.hourly>a.hourly?r:a);
function leaderCard(row,title){
  return `<article class="leader"><div><small>${title} · RANK ${row.rank}</small>
    <h3><a href="#${encodeURIComponent(row.slug)}">${safe(row.name)} ↗</a> ${badge(row.verdict)}</h3>
    <p>${money(row.implied_value_usd)} implied cap · needs <b>${pct(row.breakEven)}</b> of cap paid out to break even</p></div>
    <div class="outcome"><strong>${usd(row.net)}</strong><span>90-day net ${row.net>=0?'gain':'loss'}</span>
    <p>${usd(row.gross)} gross − ${usd(costs(row))} cost</p></div></article>`;
}
byId('leaders').innerHTML=leaderCard(rankOne,'HIGHEST IMPLIED CAP')+leaderCard(highestReturn,'HIGHEST NET PER HOUR')+
  `<a class="cta" href="#compare=${[rankOne,highestReturn].map(r=>encodeURIComponent(r.slug)).join(',')}">Compare side by side →</a>`;

/* ---------- universe ledger: every snapshot protocol lands in exactly one lane ---------- */
const colors=['#397452','#97ac78','#d1ab6e','#8e9d99'];
const buckets=Object.entries(board.ledger);
const laneNotes={
  Ranked:'No token recorded and no bridge/wrapper/CEX or live-token family match ('+board.covered+' watchlist, '+earlyCount+' early, '+parentCount+' parent-grouped).',
  Recorded:'Token symbol, price-service ID or market cap is present.',
  Products:'Bridges, exchange custody, staking receipts and wrapped exposures. Screened before the token check.',
  Related:'Version, vault or family of a token that already trades, set aside conservatively.'
};
byId('ledger').innerHTML='<div class="bar">'+buckets.map(([,n],i)=>'<i style="width:'+n/totals*100+'%;background:'+colors[i]+'"></i>').join('')+'</div>'+
  '<div class="ledgerkey">'+buckets.map(([k,n],i)=>'<span><i class="dot" style="background:'+colors[i]+'"></i>'+k+' <b>'+n+'</b></span>').join('')+'<span class="sum">= '+totals+'/'+board.examined+' · watchlist '+board.covered+'/'+board.watchCount+'</span></div>'+
  '<p class="trapshead">Screened off the ranked board · largest non-CEX wrappers, bridges & staking receipts</p>'+
  '<div class="trapchips">'+board.traps.map(t=>'<span title="'+safe(t.why)+'"><b>'+safe(t.name)+'</b> '+money(t.tvl)+'</span>').join('')+'</div>'+
  '<p class="note">Ranked splits into '+board.covered+' watchlist + '+earlyCount+' early (&lt;$50M) + '+parentCount+' parent-grouped (&ge;$50M). Zero bridges, wrappers or live tokens enter the board.</p>'+
  '<details><summary>Inspect all '+totals+' names by lane</summary><div class="inventory">'+buckets.map(([k,n])=>'<details><summary>'+k+' · '+n+'</summary><p>'+laneNotes[k]+'</p>'+
  board.inventory.filter(p=>p.lane===k).map(p=>'<span title="'+safe(p.why)+'">'+safe(p.name)+'</span>').join(' · ')+'</details>').join('')+'</div></details>';

/* ---------- value model self-check: chronological expanding walk-forward + LOO + undated ---------- */
const scoreLabels={size:'TVL',growth:'7d growth',age:'Tracked age',reach:'Chains',peers:'Peers',sectorSize:'Sector-relative TVL'};
const band50='÷'+Math.exp(-v.q25).toFixed(1)+' to ×'+Math.exp(v.q75).toFixed(1);
const band80='÷'+Math.exp(-v.lo).toFixed(1)+' to ×'+Math.exp(v.hi).toFixed(1);
const lift=1-Math.exp(wf.med)/Math.exp(wf.multMed);
const evalRows=[
  ['Walk-forward median (earlier → later)',wf.n,wf.med,wf.baseMed,wf.multMed],
  ['Full leave-one-out geo. mean',loo.n,loo.geo,loo.baseGeo,loo.multGeo],
  ['Undated priced peers (dated-only fit)',v.undated.n,v.undated.loss,v.undated.base,mult.undated]
];
byId('model').innerHTML=`<p class="selfcheck"><b>${x2(wf.med)}</b> walk-forward median miss vs <b class="bad">${x2(wf.multMed)}</b> fixed TVL multiple
  · <b>${pct(lift)}</b> smaller</p>
  <table class="evals"><thead><tr><th>Out-of-sample error (lower is better)</th><th>n</th><th>This model</th><th>Median cap</th><th>Fixed multiple</th></tr></thead><tbody>${
  evalRows.map(([name,n,m,b,f])=>`<tr><td>${name}</td><td>${n}</td><td><b>${x2(m)}</b></td><td>${x2(b)}</td><td>${x2(f)}</td></tr>`).join('')}</tbody></table>
  <p class="note">Walk-forward bands: <b>50% ${band50}</b> · <b>80% ${band80}</b>. Terms kept only when beating baseline on both earlier folds: ${v.terms.map(t=>scoreLabels[t]).join(', ')}.</p>
  <details><summary>Chronological folds, token-record proxy &amp; newest-17 tail note</summary><p>Walk-forward geo. mean is ${x2(wf.geo)} vs ${x2(wf.multGeo)} fixed multiple (${wf.within3x}/${wf.n} within 3×). On the newest 17 dated listings alone (which contain heavy-tailed outliers), geo. mean is ${x2(v.loss)} vs ${x2(mult.held)} fixed multiple. Token-record proxy uses ${o.terms.map(t=>scoreLabels[t]||t).join(', ')} (Brier ${o.loss.toFixed(3)} vs ${o.base.toFixed(3)} flat).</p></details>`;
function foldTable(model,title,format){
  const stages=[{term:'Flat baseline',scores:model.baseline},...model.accepted];
  return `<table class="folds"><caption>${title} · lower is better</caption><thead><tr><th>Added term</th><th>Earlier (${model.foldN[0]})</th><th>Later (${model.foldN[1]})</th></tr></thead><tbody>${
    stages.map(s=>`<tr><td>${scoreLabels[s.term]||s.term}</td>${s.scores.map(x=>'<td>'+format(x)+'</td>').join('')}</tr>`).join('')}</tbody></table>`;
}
byId('model').querySelector('details').insertAdjacentHTML('beforeend',foldTable(v,'Cap error',n=>Math.exp(n).toFixed(3)+'×')+foldTable(o,'Token-record Brier',n=>n.toFixed(4)));

/* ---------- board: filter, sector, search, header sort, pins, compare picks, sandbox, CSV ---------- */
const store={get(){try{return JSON.parse(localStorage.getItem('fieldwork-pins')||'[]')}catch(e){return []}},set(a){try{localStorage.setItem('fieldwork-pins',JSON.stringify(a))}catch(e){}}};
const pins=new Set(store.get().filter(s=>bySlug.has(s)));
const picks=new Set();
const tierRank={FARM:4,THIN:3,MARGINAL:2,SKIP:1};
const columns=[
  ['pick','',null],['rank','Rank',r=>r.rank],['name','Protocol / sector',r=>r.name.toLowerCase()],
  ['tvl','TVL / 7 days',r=>r.tvl],['odds','Proxy / age',r=>r.odds],['launch','If launched',r=>r.launch],
  ['implied_value_usd','Implied cap',r=>r.implied_value_usd],['verdict','Wallet verdict',r=>tierRank[r.verdict]*1e6+r.hourly],
  ['gross','Gross / cost',r=>r.gross],['hourly','Net / hr',r=>r.hourly]
];
const ascending=new Set(['rank','name']);
let scope='All',sort={key:'rank',dir:1};
const sectors=[...new Set(rows.map(r=>r.category))].sort();
byId('sector').innerHTML='<option value="">All sectors</option>'+sectors.map(s=>'<option>'+safe(s)+'</option>').join('');
function visible(){
  const q=byId('search').value.trim().toLowerCase(),sector=byId('sector').value;
  const get=columns.find(c=>c[0]===sort.key)[2];
  return rows.map(r=>priced(r)).filter(r=>(scope==='All'||scope==='FARM'&&r.verdict==='FARM'||scope==='Watchlist'&&r.watch||scope==='Early'&&r.tier==='Early'||scope==='Pinned'&&pins.has(r.slug))&&
    (!sector||r.category===sector)&&[r.name,r.category,...r.chains].join(' ').toLowerCase().includes(q))
    .sort((a,b)=>{const x=get(a),y=get(b);return (x<y?-1:x>y?1:0)*sort.dir||a.rank-b.rank;});
}
const setAside=board.inventory.filter(p=>p.lane!=='Ranked');
const scopeCounts=()=>({All:rows.length,FARM:rows.filter(r=>priced(r).verdict==='FARM').length,Watchlist:board.covered,Early:earlyCount,Pinned:pins.size,Screened:setAside.length});
function renderBoard(){
  const q=byId('search').value.trim().toLowerCase(),counts=scopeCounts();
  const compact=(scope!=='All'||picks.size>=2)&&scope!=='Screened';
  byId('overview').classList.toggle('lens',compact&&picks.size>=2);
  byId('filters').innerHTML=['All','FARM','Watchlist','Early','Pinned','Screened'].map(s=>'<button data-scope="'+s+'" aria-pressed="'+(s===scope)+'">'+s+' <span>'+counts[s]+'</span></button>').join('');
  if(scope==='Screened'){
    const list=setAside.filter(p=>(p.name+' '+p.lane+' '+p.why).toLowerCase().includes(q)).sort((a,b)=>b.tvl-a.tvl);
    byId('boardtitle').textContent='Screened & live-token ledger (kept off pre-token rankings)';
    byId('count').textContent=list.length+' of '+setAside.length+' set-aside protocols';
    byId('head').innerHTML='<tr><th>Protocol</th><th>Ledger lane</th><th>Snapshot TVL</th><th>Why not ranked as a pre-token launch</th></tr>';
    byId('list').innerHTML=list.slice(0,120).map(p=>'<tr><td><b>'+safe(p.name)+'</b></td><td><span class="badge">'+p.lane+'</span></td><td>'+money(p.tvl)+'</td><td class="left">'+safe(p.why)+'</td></tr>').join('')||'<tr><td colspan="4">No matching set-aside protocols.</td></tr>';
    tray();return;
  }
  const selected=visible();
  const activeCol=columns.find(c=>c[0]===sort.key)[1];
  byId('boardtitle').innerHTML=(scope==='All'?'Protocol board':scope+' candidates')+(sort.key==='rank'?'':' <small class="sorttag">sorted by '+activeCol+' '+(sort.dir>0?'asc':'desc')+'</small>');
  byId('head').innerHTML='<tr>'+columns.map(([key,label])=>key==='pick'?'<th aria-label="Pin and compare">★ / ⇄</th>':
    `<th aria-sort="${sort.key===key?(sort.dir>0?'ascending':'descending'):'none'}"><button data-sort="${key}">${label}<i>${sort.key===key?(sort.dir>0?'▲':'▼'):'↕'}</i></button></th>`).join('')+'</tr>';
  byId('count').textContent=selected.length+' of '+rows.length+' ranked · '+sceneLabel();
  byId('list').innerHTML=selected.map(r=>'<tr class="'+(picks.has(r.slug)?'picked':'')+'"><td class="pick"><button class="pin" data-pin="'+r.slug+'" aria-pressed="'+pins.has(r.slug)+'" title="Pin">'+(pins.has(r.slug)?'★':'☆')+'</button><input type="checkbox" data-pick="'+r.slug+'" '+(picks.has(r.slug)?'checked':'')+' aria-label="Compare '+safe(r.name)+'"></td>'+
    '<td>'+r.rank+'</td><td><a href="#'+encodeURIComponent(r.slug)+'"><b>'+safe(r.name)+' ↗</b></a><small>'+safe(r.category)+' · '+safe(r.tier)+'</small></td>'+
    '<td>'+money(r.tvl)+'<small>'+signed(r.change)+'</small></td><td>'+pct(r.odds)+'<small>'+(r.days===null?'age unknown':Math.round(r.days)+' days')+'</small></td>'+
    '<td>'+money(r.launch)+'</td><td><b>'+money(r.implied_value_usd)+'</b><small>P25–75 '+money(r.p25)+'–'+money(r.p75)+'</small></td><td>'+badge(r.verdict)+'</td>'+
    '<td>'+usd(r.gross)+'<small>cost '+usd(costs(r))+'</small></td><td class="'+(r.net>=0?'pos':'neg')+'">'+usd(r.hourly)+'</td></tr>').join('')||'<tr><td colspan="10">No matching protocols.</td></tr>';
  tray();
}
function tray(){
  const list=[...picks].map(s=>bySlug.get(s)).filter(Boolean);
  byId('tray').hidden=!list.length;
  if(!list.length)return;
  const href='#compare='+list.map(r=>encodeURIComponent(r.slug)).join(',');
  if(list.length<2){
    byId('tray').innerHTML='<div class="traybar"><span>Compare 1/3 · <b>'+safe(list[0].name)+'</b> (check up to 2 more rows)</span><div><a class="cta" href="'+href+'">Open comparison →</a> <button data-clear>Clear</button></div></div>';
    return;
  }
  const cols=list.map(r=>priced(r)),half=list.map(r=>priced(r,{...scene,drop:scene.drop/2}));
  byId('tray').innerHTML='<div class="traybar"><span>SIDE-BY-SIDE COMPARISON · '+cols.length+'/3 SELECTED · '+safe(sceneLabel().toUpperCase())+'</span><div><a class="cta" href="'+href+'">Full comparison →</a> <button data-clear>Clear</button></div></div>'+
    '<div class="traygrid">'+cols.map((r,i)=>'<article><small>RANK '+r.rank+' · '+safe(r.category).toUpperCase()+' · '+safe(r.tier).toUpperCase()+'</small><h3><a href="#'+encodeURIComponent(r.slug)+'">'+safe(r.name)+' ↗</a> '+badge(r.verdict)+'</h3>'+
    line('TVL · 7d · tracked age',money(r.tvl)+' · '+signed(r.change)+' · '+(r.days===null?'n/a':Math.round(r.days)+'d'))+
    line('Peer cap × proxy → implied',money(r.launch)+' × '+pct(r.odds)+' = '+money(r.implied_value_usd))+
    line('Gross − (fees + carry)',usd(r.gross)+' − '+usd(costs(r))+' = '+usd(r.net))+
    line('Net / active hr · break-even',usd(r.hourly)+'/hr · pool ≥ '+pct(r.breakEven))+
    line('Half pool ('+pct(scene.drop/2)+') downside',usd(half[i].net)+' net · '+half[i].verdict)+'</article>').join('')+'</div>';
}
byId('filters').onclick=e=>{const b=e.target.closest('[data-scope]');if(b){scope=b.dataset.scope;renderBoard();}};
byId('head').onclick=e=>{const b=e.target.closest('[data-sort]');if(!b)return;const key=b.dataset.sort;
  sort=sort.key===key?{key,dir:-sort.dir}:{key,dir:ascending.has(key)?1:-1};renderBoard();};
byId('list').onclick=e=>{const p=e.target.closest('[data-pin]');if(!p)return;const s=p.dataset.pin;pins.has(s)?pins.delete(s):pins.add(s);store.set([...pins]);renderBoard();};
byId('list').onchange=e=>{const s=e.target.dataset.pick;if(!s)return;
  if(e.target.checked){if(picks.size>=3)picks.delete(picks.values().next().value);picks.add(s);}else picks.delete(s);renderBoard();};
byId('tray').onclick=e=>{if(e.target.matches('[data-clear]')){picks.clear();renderBoard();}};
byId('search').oninput=byId('sector').onchange=renderBoard;
byId('toggle-sandbox').onclick=()=>{
  const bar=byId('sandboxbar'),open=bar.hidden;bar.hidden=!open;
  byId('toggle-sandbox').setAttribute('aria-expanded',String(open));
};
for(const id of ['s-deposit','s-drop','s-days'])byId(id).onchange=()=>{
  scene.deposit=+byId('s-deposit').value;scene.drop=+byId('s-drop').value;scene.days=+byId('s-days').value;renderBoard();};
byId('s-reset').onclick=()=>{
  Object.assign(scene,DEFAULT);byId('s-deposit').value='1000';byId('s-drop').value='0.05';byId('s-days').value='90';renderBoard();};
byId('csv').onclick=()=>{
  const head=['rank','slug','name','sector','tier','tvl_usd','change_7d','token_proxy','launch_cap_usd','implied_value_usd','p25_usd','p75_usd','p10_usd','p90_usd','verdict','gross_usd','cost_usd','net_usd','net_per_hour'];
  const cell=x=>/[",\n]/.test(String(x))?'"'+String(x).replace(/"/g,'""')+'"':x;
  const body=visible().map(r=>[r.rank,r.slug,r.name,r.category,r.tier,r.tvl,r.change??'',r.odds.toFixed(4),r.launch,r.implied_value_usd,r.p25,r.p75,r.low,r.high,r.verdict,r.gross.toFixed(2),costs(r).toFixed(2),r.net.toFixed(2),r.hourly.toFixed(2)].map(cell).join(','));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[head.join(','),...body].join('\n')],{type:'text/csv'}));
  a.download='launch-radar-'+board.as_of+'.csv';a.click();URL.revokeObjectURL(a.href);
};

/* ---------- protocol file ---------- */
function select(id,options,current,label){
  return '<label>'+label+' <select id="'+id+'">'+options.map(([n,s])=>'<option value="'+n+'" '+(n===current?'selected':'')+'>'+s+'</option>').join('')+'</select></label>';
}
function traceLine(fit,kind){
  const cap=kind==='cap';
  const pieces=fit.effects.map(({term,delta})=>scoreLabels[term]+' '+(cap?'×'+Math.exp(delta).toFixed(2):(delta>=0?'+':'')+(100*delta).toFixed(1)+'pp'));
  return '<p class="trace"><b>'+(cap?money(Math.exp(fit.base)):pct(fit.base))+' base</b> · '+pieces.join(' · ')+(cap?'':' · bounded 1–99%')+'</p>';
}
function stepParts(s){const [t,c,...body]=s.split(' · ');return {t,c,body:body.join(' · '),min:parseFloat(t)||0,fee:parseFloat(c.replace('$',''))||0};}
function detail(r){
  const recomputed=Math.round(r.launch*r.odds);
  const steps=r.farm_steps.map(stepParts),mins=steps.reduce((a,s)=>a+s.min,0);
  byId('detail').innerHTML='<a class="back" href="#">← Protocol board</a><div class="filehead"><div><small>PROTOCOL FILE &nbsp; / &nbsp; RANK '+r.rank+' OF '+rows.length+' · '+safe(r.tier).toUpperCase()+'</small><h1>'+safe(r.name)+'<span>.</span></h1><p class="heroMeta">'+safe(r.category)+' · '+safe(r.chains.slice(0,4).join(' / '))+(r.chains.length>4?' +'+(r.chains.length-4):'')+' · '+(r.days===null?'Unknown listing age':Math.round(r.days)+' days tracked, no token')+' · '+(r.change===null?'7d unreported':r.change.toFixed(1)+'% TVL in 7d')+'</p></div>'+
  '<div class="fileacts"><a class="cta" href="#compare='+[r,rankOne].filter((p,i,a)=>a.indexOf(p)===i).map(p=>encodeURIComponent(p.slug)).join(',')+'">Compare with rank 1 →</a></div></div>'+
  '<div class="detailgrid"><div><article class="card"><h2>Valuation bridge</h2>'+line('Peer estimate if launched',money(r.launch))+traceLine(r.capFit,'cap')+line('Token-record proxy',pct(r.odds))+traceLine(r.proxyFit,'proxy')+line('Odds-adjusted implied value',money(r.implied_value_usd))+line('Walk-forward 50% band ('+band50+')',money(r.p25)+' – '+money(r.p75))+line('Walk-forward 80% band ('+band80+')',money(r.low)+' – '+money(r.high))+'<p class="check">'+(recomputed===r.implied_value_usd?'✓ Cap × proxy matches board.json':'Value mismatch')+'</p></article>'+
  '<article class="card"><h2>Nearest priced peers · leave-one-out check</h2>'+r.nearest.map(p=>{const ratio=Math.max(p.cap/p.loo,p.loo/p.cap).toFixed(1)+'×';return line(safe(p.name)+' · '+money(p.tvl)+' TVL',money(p.cap)+' cap · LOO '+money(p.loo)+' ('+ratio+')');}).join('')+'<p class="note">Observed cap vs model trained without that peer. Walk-forward median miss: '+x2(wf.med)+' vs '+x2(wf.multMed)+' fixed multiple.</p></article>'+
  '<article class="card"><h2>Participation scenario</h2><div class="scenarios">'+select('deposit',[[250,'$250'],[1000,'$1k'],[5000,'$5k']],1000,'Stake')+select('drop',[[.01,'1%'],[.025,'2.5%'],[.05,'5%'],[.1,'10%']],.05,'Pool')+select('days',[[30,'30d'],[90,'90d'],[180,'180d']],90,'Hold')+'</div><div id="scenario"></div></article></div>'+
  '<article class="card"><h2>Field plan &nbsp;'+badge(r.verdict)+'</h2><p class="note">$1,000 principal · 90 days · '+steps.length+' steps · '+mins+' active minutes · '+usd(r.fees)+' fee allowance + '+usd(r.carry)+' carry</p><p class="plancompare">'+safe(r.name)+' '+usd(r.net)+' net · '+safe(rankOne.name)+' (rank 1) '+usd(rankOne.net)+' · same wallet, same costs model</p><ol class="plan">'+
  steps.map(s=>'<li><b>'+safe(s.t+' / '+s.c)+'</b><span>'+safe(s.body)+'</span></li>').join('')+'</ol></article></div>';
  function scenario(){
    const deposit=+byId('deposit').value,horizon=+byId('days').value,drop=+byId('drop').value;
    const w=evaluateWallet({implied:r.implied_value_usd,tvl:r.tvl,fees:r.fees,hours:hoursFor(r,horizon),deposit,horizon,drop});
    byId('scenario').innerHTML=[line('Pro-rata gross',usd(w.gross)),line('Fees + carry',usd(r.fees)+' + '+usd(w.carry)),line('Net after costs',usd(w.net)),
      line('Net per active hour',usd(w.hourly)+' '+badge(w.verdict)),line('Break-even pool',pct(w.breakEven)),line('Pool for $15/hr',pct(w.farmPool)),
      '<p class="note">Wallet share = stake / (TVL + stake). With no distribution the loss is '+usd(w.costs)+', before asset losses or slippage.</p>'].join('');
  }
  for(const id of ['deposit','drop','days'])byId(id).onchange=scenario;
  scenario();
}

/* ---------- comparison: up to three protocols, same wallet ---------- */
function compare(list){
  const cols=list.map(r=>priced(r)),half=cols.map(r=>priced(r,{...scene,drop:scene.drop/2}));
  const best=(f,hi=true)=>{const v=cols.map(f),m=hi?Math.max(...v):Math.min(...v);return v.map(x=>x===m&&cols.length>1);};
  const row=(l,c,m)=>'<tr><th>'+l+'</th>'+c.map((x,i)=>'<td'+(m&&m[i]?' class="win"':'')+'>'+x+'</td>').join('')+'</tr>';
  const steps=cols.map(r=>r.farm_steps.map(stepParts));
  byId('compare').innerHTML='<a class="back" href="#">← Protocol board</a><div class="filehead"><div><small>SIDE BY SIDE · '+sceneLabel().toUpperCase()+'</small><h1>Compare<span>.</span></h1><p class="heroMeta">Same wallet model and costs. Share = stake / (TVL + stake).</p></div>'+
    '<label class="addcmp">Add <select id="addcmp"><option value="">protocol…</option>'+rows.filter(r=>!list.includes(r)).map(r=>'<option value="'+r.slug+'">'+r.rank+' · '+safe(r.name)+'</option>').join('')+'</select></label></div>'+
    '<table class="cmp"><thead><tr><th></th>'+cols.map(r=>'<th><small>RANK '+r.rank+' · '+safe(r.category)+'</small><a href="#'+encodeURIComponent(r.slug)+'">'+safe(r.name)+' ↗</a> '+badge(r.verdict)+(list.length>1?' <a class="drop" href="#compare='+list.filter(p=>p!==r).map(p=>encodeURIComponent(p.slug)).join(',')+'">remove</a>':'')+'</th>').join('')+'</tr></thead><tbody>'+
    '<tr class="group"><th colspan="'+(cols.length+1)+'">Value model</th></tr>'+
    row('TVL · 7d · age',cols.map(r=>money(r.tvl)+' · '+signed(r.change)+' · '+(r.days===null?'n/a':Math.round(r.days)+'d')))+
    row('Peer cap × proxy',cols.map(r=>money(r.launch)+' × '+pct(r.odds)))+
    row('Implied cap · 50% band',cols.map(r=>'<b>'+money(r.implied_value_usd)+'</b> <small>'+money(r.p25)+'–'+money(r.p75)+'</small>'),best(r=>r.implied_value_usd))+
    '<tr class="group"><th colspan="'+(cols.length+1)+'">Wallet · '+safe(sceneLabel())+'</th></tr>'+
    row('Share · gross · cost',cols.map(r=>(r.share*1e6).toFixed(1)+' ppm · '+usd(r.gross)+' − '+usd(costs(r))),best(r=>r.gross))+
    row('Net · net / hr',cols.map(r=>'<b class="'+(r.net>=0?'pos':'neg')+'">'+usd(r.net)+'</b> · '+usd(r.hourly)+'/hr '+badge(r.verdict)),best(r=>r.hourly))+
    row('Break-even · $15/hr pool',cols.map(r=>pct(r.breakEven)+' · '+pct(r.farmPool)),best(r=>r.breakEven,false))+
    row('Half pool ('+pct(scene.drop/2)+') · $0 drop',half.map((h,i)=>usd(h.net)+' '+badge(h.verdict)+' · '+usd(-costs(cols[i]))),best(r=>half[cols.indexOf(r)].net))+
    '<tr class="group"><th colspan="'+(cols.length+1)+'">Field plan</th></tr>'+
    row('Steps · time · fees',steps.map(s=>s.length+' steps · '+s.reduce((a,x)=>a+x.min,0)+' min · '+usd(s.reduce((a,x)=>a+x.fee,0))))+
    row('First action',steps.map(s=>'<small>'+safe(s[0].body)+'</small>'))+
    row('Decision rule',steps.map(s=>'<small>'+safe(s[s.length-1].body)+'</small>'))+
    row('Nearest peer (LOO)',cols.map(r=>safe(r.nearest[0].name)+' <small>'+money(r.nearest[0].cap)+' vs '+money(r.nearest[0].loo)+'</small>'))+'</tbody></table>';
  byId('addcmp').onchange=e=>{if(e.target.value)location.hash='compare='+[...list.slice(-2),bySlug.get(e.target.value)].map(p=>encodeURIComponent(p.slug)).join(',');};
}

/* ---------- router ---------- */
function route(){
  const h=decodeURIComponent(location.hash.slice(1));
  const list=h.startsWith('compare=')?h.slice(8).split(',').map(s=>bySlug.get(s)).filter(Boolean).slice(0,3):null;
  const r=list?null:bySlug.get(h);
  byId('overview').hidden=!!(r||list?.length);byId('detail').hidden=!r;byId('compare').hidden=!list?.length;
  if(r)detail(r);else if(list?.length)compare(list);else renderBoard();
  window.scrollTo(0,0);
}
window.onhashchange=route;
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();history.replaceState(null,'',a.getAttribute('href'));route();});
route();

/* ---------- scatter: implied cap against wallet net per hour; zero line splits gain from loss ---------- */
const canvas=byId('map'),ctx=canvas.getContext('2d');
const xs=rows.map(r=>Math.log10(r.implied_value_usd)),ys=rows.map(r=>r.hourly);
const axis=(n,a,lo,hi)=>lo+(n-Math.min(...a))/(Math.max(...a)-Math.min(...a)||1)*(hi-lo);
const yPos=n=>axis(n,ys,138,12);
ctx.strokeStyle='#a7b8aa';ctx.beginPath();ctx.moveTo(55,yPos(0));ctx.lineTo(655,yPos(0));ctx.stroke();
ctx.fillStyle='#456353';ctx.font='19px monospace';ctx.fillText('$0/h',0,yPos(0)+6);
rows.forEach((r,i)=>{ctx.beginPath();ctx.fillStyle=r.hourly>0?'#457e40':'#839d98';ctx.arc(axis(xs[i],xs,65,650),yPos(r.hourly),4,0,Math.PI*2);ctx.fill();});
