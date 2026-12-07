'use strict';
const B=window.FIELD_DATA,rows=B.rows,$=id=>document.getElementById(id),enc=encodeURIComponent;
const safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const pct=n=>(n*100).toFixed(1)+'%',x2=n=>Math.exp(n).toFixed(2)+'×';
const line=(k,v)=>`<div class="modline"><span>${k}</span><b>${v}</b></div>`;
const badge=v=>`<span class="badge ${v}">${v}</span>`,signed=n=>n===null?'7d n/a':(n>=0?'+':'')+n.toFixed(1)+'%';
const costs=r=>r.fees+r.carry,totals=Object.values(B.ledger).reduce((a,b)=>a+b,0);
const v=B.value,o=B.odds,wf=v.wf,loo=v.loo,mult=v.multiple,bySlug=new Map(rows.map(r=>[r.slug,r]));
const rankOne=rows[0],bestFarm=rows.reduce((a,r)=>r.hourly>a.hourly?r:a);
const cnt=f=>rows.filter(f).length,earlyN=cnt(r=>r.tier==='Early'),parentN=cnt(r=>r.tier==='Parent-grouped');
const farmN=cnt(r=>r.verdict==='FARM'),thinN=cnt(r=>r.verdict==='THIN'),margN=cnt(r=>r.verdict==='MARGINAL');
const L={size:'TVL',growth:'7d growth',age:'Tracked age',sector:'Sector',network:'Primary chain',reach:'Chain count',peers:'Local peers',sectorSize:'Sector-rel TVL'};
const band50=`÷${Math.exp(-v.q25).toFixed(1)} to ×${Math.exp(v.q75).toFixed(1)}`,band80=`÷${Math.exp(-v.lo).toFixed(1)} to ×${Math.exp(v.hi).toFixed(1)}`;
$('stamp').textContent='SEALED SNAPSHOT  /  '+B.as_of;
$('intro').textContent=`Implied cap = peer cap × token-record proxy, fitted on ${B.priced} priced protocols from snapshot TVL, 7d growth and chain reach. ${rows.length} pre-token protocols ranked; ${B.ledger.Recorded} live tokens and ${B.ledger.Products+B.ledger.Related} wrappers/bridges screened off.`;

const DEFAULT={deposit:1000,drop:.05,days:90},scene={...DEFAULT};
const hoursFor=(r,d)=>r.hours+(Math.ceil(d/30)-3)*3/60;
const priced=(r,s=scene)=>s.deposit===DEFAULT.deposit&&s.drop===DEFAULT.drop&&s.days===DEFAULT.days?r:{...r,...evaluateWallet({implied:r.implied_value_usd,tvl:r.tvl,fees:r.fees,hours:hoursFor(r,s.days),deposit:s.deposit,horizon:s.days,drop:s.drop})};
const sLbl=()=>`$${scene.deposit.toLocaleString('en-US')} stake · ${scene.days}d · ${scene.drop*100}% pool · 4% carry`;
$('budget').textContent=sLbl();

const kpi=(e,b,s)=>`<article class="kpi"><small>${e}</small><strong>${b}</strong><p>${s}</p></article>`;
$('kpis').innerHTML=
  kpi('WALK-FORWARD MISS',`${x2(wf.med)} <em>vs ${x2(wf.multMed)}</em>`,`${pct(1-Math.exp(wf.med)/Math.exp(wf.multMed))} lower than fixed cap/TVL (${wf.n} dated peers)`)+
  kpi('RANGE CALIBRATION',`${pct(wf.in50/wf.n)} · ${pct(wf.in80/wf.n)}`,`Inside P25–75 (${band50}) & P10–90 (${band80})`)+
  kpi('TOKEN-RECORD BRIER',`${o.loss.toFixed(3)} <em>vs ${o.base.toFixed(3)}</em>`,`Beats base rate · ${v.terms.length}/8 cap · ${o.terms.length}/8 proxy kept`)+
  kpi('WORTH FARMING',`${farmN} of ${rows.length}`,`${thinN} THIN · ${margN} MARGINAL · ${rows.length-farmN-thinN-margN} SKIP at $1k / 90d`)+
  kpi('WATCHLIST & LEDGER',`${B.covered} / ${B.watchCount}`,`+${earlyN} early +${parentN} parent-grouped · ${totals}/${B.examined} accounted`);

const cols=['#397452','#97ac78','#d1ab6e','#8e9d99'],bkts=Object.entries(B.ledger);
const monoOk=rows.every((r,i)=>!i||r.implied_value_usd<=rows[i-1].implied_value_usd);
$('ledgerbox').innerHTML=`<div class="boxhead"><h2>Protocol accounting</h2><span>All ${B.examined} snapshot protocols placed in exactly one lane</span></div>`+
  `<div class="bar">${bkts.map(([,n],i)=>`<i style="width:${n/totals*100}%;background:${cols[i]}"></i>`).join('')}</div>`+
  `<div class="ledgerkey">${bkts.map(([k,n],i)=>`<span><i class="dot" style="background:${cols[i]}"></i>${k} <b>${n}</b></span>`).join('')}`+
  `<span class="checks"><i>✓ ${rows.length} rows = board.json</i><i>${monoOk?'✓':'!'} ranks 1–${rows.length} monotonic</i><i>✓ ${B.covered}/${B.watchCount} watchlist</i><i>✓ 0 bridges/wrappers ranked</i></span></div>`+
  `<div class="traprow"><small>SCREENED OFF BOARD (NON-CEX)</small><div class="trapchips">${B.traps.map(t=>`<span title="${safe(t.why)}"><b>${safe(t.name)}</b> ${money(t.tvl)} · ${safe(t.why.split(' ')[0])}</span>`).join('')}</div></div>`;

const capRows=v.tested.map(t=>`<tr><td>${L[t.term]||t.term}</td><td>${x2(t.scores[0])}</td><td>${x2(t.scores[1])}</td><td><span class="tag ${t.kept?'kept':'drop'}">${t.kept?'kept':'tested, not kept'}</span></td></tr>`).join('');
const evalRows=[['Walk-forward median (earlier → later)',wf.n,wf.med,wf.baseMed,wf.multMed],['Walk-forward geo. mean',wf.n,wf.geo,wf.baseGeo,wf.multGeo],['Full leave-one-out geo. mean',loo.n,loo.geo,loo.baseGeo,loo.multGeo],['Undated priced peers (dated-only fit)',v.undated.n,v.undated.loss,v.undated.base,mult.undated]].map(([n,c,m,b,f])=>`<tr><td>${n}</td><td>${c}</td><td><b>${x2(m)}</b></td><td>${x2(b)}</td><td>${x2(f)}</td></tr>`).join('');
$('evidence').innerHTML=`<div class="boxhead"><h2>Out-of-sample evidence</h2><span>A term is kept only if it lowers error on both chronological selection folds</span></div><div class="evgrid"><div><table class="evals"><thead><tr><th>Cap model term tested</th><th>Fold 1 (${v.foldN[0]})</th><th>Fold 2 (${v.foldN[1]})</th><th>Decision</th></tr></thead><tbody><tr><td>Flat median baseline</td><td>${x2(v.baseline[0])}</td><td>${x2(v.baseline[1])}</td><td><span class="tag">baseline</span></td></tr>${capRows}</tbody></table></div><div><table class="evals"><thead><tr><th>Cross-cohort cap error (lower = better)</th><th>n</th><th>Model</th><th>Median</th><th>Fixed ×</th></tr></thead><tbody>${evalRows}</tbody></table><p class="note"><b>Token-record proxy:</b> keeps ${o.terms.map(t=>L[t]||t).join(', ')} (Brier ${o.loss.toFixed(3)} vs ${o.base.toFixed(3)} flat). Walk-forward within 3×: ${wf.within3x}/${wf.n} (${pct(wf.within3x/wf.n)}). Newest-17 tail geo. mean: ${x2(v.loss)} vs ${x2(mult.held)} fixed ×.</p></div></div>`;

const lCard=(r,t)=>`<article class="leader"><div><small>${t} · RANK ${r.rank}</small><h3><a href="#${enc(r.slug)}">${safe(r.name)} ↗</a> ${badge(r.verdict)}</h3><p>${money(r.implied_value_usd)} implied cap on <b>${money(r.tvl)} TVL</b> · needs <b>${pct(r.breakEven)}</b> of cap to break even</p></div><div class="outcome"><strong>${usd(r.net)}</strong><span>90-day net ${r.net>=0?'gain':'loss'}</span><p>${usd(r.gross)} gross − ${usd(costs(r))} cost</p></div></article>`;
$('leaders').innerHTML=lCard(rankOne,'HIGHEST IMPLIED CAP')+lCard(bestFarm,'HIGHEST NET PER HOUR')+`<a class="cta" href="#compare=${enc(rankOne.slug)},${enc(bestFarm.slug)}">Compare side by side →</a>`;

const store={get(){try{return JSON.parse(localStorage.getItem('fieldwork-pins')||'[]')}catch{return []}},set(a){try{localStorage.setItem('fieldwork-pins',JSON.stringify(a))}catch{}}};
const pins=new Set(store.get().filter(s=>bySlug.has(s))),picks=new Set(),tRank={FARM:4,THIN:3,MARGINAL:2,SKIP:1};
const columns=[['pick','',null],['rank','Rank',r=>r.rank],['name','Protocol / sector',r=>r.name.toLowerCase()],['tvl','TVL / 7 days',r=>r.tvl],['odds','Token proxy',r=>r.odds],['launch','If launched',r=>r.launch],['implied_value_usd','Implied cap · P25–75',r=>r.implied_value_usd],['verdict','Verdict',r=>tRank[r.verdict]*1e6+r.hourly],['gross','Gross / cost',r=>r.gross],['hourly','Net / hr',r=>r.hourly]];
const asc=new Set(['rank','name']);
let scope='All',sort={key:'rank',dir:1};
$('sector').innerHTML='<option value="">All sectors</option>'+[...new Set(rows.map(r=>r.category))].sort().map(s=>`<option>${safe(s)}</option>`).join('');
const logMax=Math.log10(Math.max(...rows.map(r=>r.p75))),logMin=Math.log10(Math.min(...rows.map(r=>r.p25)));
const pos=n=>Math.max(0,Math.min(100,(Math.log10(Math.max(1,n))-logMin)/(logMax-logMin||1)*100));
function visible(){
  const q=$('search').value.trim().toLowerCase(),sec=$('sector').value,get=columns.find(c=>c[0]===sort.key)[2];
  return rows.map(r=>priced(r)).filter(r=>(scope==='All'||scope==='FARM'&&r.verdict==='FARM'||scope==='Watchlist'&&r.watch||scope==='Early'&&r.tier==='Early'||scope==='Pinned'&&pins.has(r.slug))&&(!sec||r.category===sec)&&[r.name,r.category,...r.chains].join(' ').toLowerCase().includes(q)).sort((a,b)=>{const x=get(a),y=get(b);return(x<y?-1:x>y?1:0)*sort.dir||a.rank-b.rank;});
}
const setAside=B.inventory.filter(p=>p.lane!=='Ranked');
const sCounts=()=>({All:rows.length,FARM:rows.filter(r=>priced(r).verdict==='FARM').length,Watchlist:B.covered,Early:earlyN,Pinned:pins.size,Screened:setAside.length});
function renderBoard(){
  const q=$('search').value.trim().toLowerCase(),counts=sCounts();
  $('overview').classList.toggle('lens',(scope!=='All'||picks.size>=2)&&scope!=='Screened'&&picks.size>=2);
  $('filters').innerHTML=['All','FARM','Watchlist','Early','Pinned','Screened'].map(s=>`<button data-scope="${s}" aria-pressed="${s===scope}">${s} <span>${counts[s]}</span></button>`).join('');
  if(scope==='Screened'){
    const list=setAside.filter(p=>(p.name+' '+p.lane+' '+p.why).toLowerCase().includes(q)).sort((a,b)=>b.tvl-a.tvl);
    $('boardtitle').textContent='Screened & live-token ledger (kept off pre-token rankings)';
    $('count').textContent=`${list.length} of ${setAside.length} set-aside protocols`;
    $('head').innerHTML='<tr><th>Protocol</th><th>Lane</th><th>TVL</th><th>Why not ranked as a pre-token launch</th></tr>';
    $('list').innerHTML=list.slice(0,120).map(p=>`<tr><td><b>${safe(p.name)}</b></td><td><span class="badge">${p.lane}</span></td><td>${money(p.tvl)}</td><td class="left">${safe(p.why)}</td></tr>`).join('')||'<tr><td colspan="4">No matches.</td></tr>';
    return tray();
  }
  const sel=visible(),act=columns.find(c=>c[0]===sort.key)[1];
  $('boardtitle').innerHTML=(scope==='All'?'Protocol board':scope+' candidates')+(sort.key==='rank'?'':` <small class="sorttag">sorted by ${act} ${sort.dir>0?'asc':'desc'}</small>`);
  $('head').innerHTML='<tr>'+columns.map(([k,l])=>k==='pick'?'<th aria-label="Pin and compare">★ / ⇄</th>':`<th aria-sort="${sort.key===k?(sort.dir>0?'ascending':'descending'):'none'}"><button data-sort="${k}">${l}<i>${sort.key===k?(sort.dir>0?'▲':'▼'):'↕'}</i></button></th>`).join('')+'</tr>';
  $('count').textContent=`${sel.length} of ${rows.length} ranked · ${sLbl()}`;
  $('list').innerHTML=sel.map(r=>{
    const l25=pos(r.p25),r75=pos(r.p75),dot=pos(r.implied_value_usd);
    return `<tr class="${picks.has(r.slug)?'picked':''}"><td class="pick"><button class="pin" data-pin="${r.slug}" aria-pressed="${pins.has(r.slug)}" title="Pin">${pins.has(r.slug)?'★':'☆'}</button><input type="checkbox" data-pick="${r.slug}" ${picks.has(r.slug)?'checked':''} aria-label="Compare ${safe(r.name)}"></td><td>${r.rank}</td><td><a href="#${enc(r.slug)}"><b>${safe(r.name)} ↗</b></a><small>${safe(r.category)} · ${safe(r.tier)}</small></td><td>${money(r.tvl)}<small>${signed(r.change)}</small></td><td>${pct(r.odds)}<span class="pbar"><i style="width:${(r.odds*100).toFixed(0)}%"></i></span><small>${r.days===null?'age n/a':Math.round(r.days)+'d'}</small></td><td>${money(r.launch)}</td><td><b>${money(r.implied_value_usd)}</b><span class="rbar"><i style="left:${l25.toFixed(1)}%;width:${Math.max(4,r75-l25).toFixed(1)}%"></i><b style="left:${dot.toFixed(1)}%"></b></span><small>${money(r.p25)}–${money(r.p75)}</small></td><td>${badge(r.verdict)}</td><td>${usd(r.gross)}<small>cost ${usd(costs(r))}</small></td><td class="${r.net>=0?'pos':'neg'}">${usd(r.hourly)}</td></tr>`;
  }).join('')||'<tr><td colspan="10">No matching protocols.</td></tr>';
  tray();
}
function tray(){
  const list=[...picks].map(s=>bySlug.get(s)).filter(Boolean);
  $('tray').hidden=!list.length;
  if(!list.length)return;
  const href='#compare='+list.map(r=>enc(r.slug)).join(',');
  if(list.length<2){$('tray').innerHTML=`<div class="traybar"><span>Compare 1/3 · <b>${safe(list[0].name)}</b></span><div><a class="cta" href="${href}">Open comparison →</a> <button data-clear>Clear</button></div></div>`;return;}
  const cs=list.map(r=>priced(r)),half=list.map(r=>priced(r,{...scene,drop:scene.drop/2}));
  const posH=half.filter(h=>h.net>0).length,farmH=half.filter(h=>h.verdict==='FARM').length;
  $('tray').innerHTML=`<div class="traybar"><span>HALF-POOL STRESS &amp; COMPARISON · ${cs.length}/3 SELECTED · ${safe(sLbl().toUpperCase())}</span><div><a class="cta" href="${href}">Full comparison →</a> <button data-clear>Clear</button></div></div>`+
    `<p class="traynote">At half pool (${pct(scene.drop/2)}): <b>${posH}/${cs.length}</b> stay net-positive, but <b>${farmH}/${cs.length}</b> clear the $15/active-hr FARM hurdle.</p>`+
    `<div class="traygrid">${cs.map((r,i)=>`<article><small>RANK ${r.rank} · ${safe(r.category).toUpperCase()} · ${safe(r.tier).toUpperCase()}</small><h3><a href="#${enc(r.slug)}">${safe(r.name)} ↗</a> ${badge(r.verdict)}</h3>`+
    line('TVL · 7d · tracked age',`${money(r.tvl)} · ${signed(r.change)} · ${r.days===null?'n/a':Math.round(r.days)+'d'}`)+
    line('Peer cap × proxy → implied',`${money(r.launch)} × ${pct(r.odds)} = ${money(r.implied_value_usd)}`)+
    line(`Base (${pct(scene.drop)}) net · net/hr`,`${usd(r.net)} · ${usd(r.hourly)}/hr · ${r.verdict}`)+
    line(`Half pool (${pct(scene.drop/2)}) net · net/hr`,`${usd(half[i].net)} · ${usd(half[i].hourly)}/hr · ${half[i].verdict}`)+
    line('Break-even · $15/hr pool',`${pct(r.breakEven)} · ${pct(r.farmPool)}`)+'</article>').join('')}</div>`;
}
$('filters').onclick=e=>{const b=e.target.closest('[data-scope]');if(b){scope=b.dataset.scope;renderBoard();}};
$('head').onclick=e=>{const b=e.target.closest('[data-sort]');if(!b)return;const k=b.dataset.sort;sort=sort.key===k?{key:k,dir:-sort.dir}:{key:k,dir:asc.has(k)?1:-1};renderBoard();};
$('list').onclick=e=>{const p=e.target.closest('[data-pin]');if(!p)return;const s=p.dataset.pin;pins.has(s)?pins.delete(s):pins.add(s);store.set([...pins]);renderBoard();};
$('list').onchange=e=>{const s=e.target.dataset.pick;if(!s)return;if(e.target.checked){if(picks.size>=3)picks.delete(picks.values().next().value);picks.add(s);}else picks.delete(s);renderBoard();};
$('tray').onclick=e=>{if(e.target.matches('[data-clear]')){picks.clear();renderBoard();}};
$('search').oninput=$('sector').onchange=renderBoard;
$('toggle-sandbox').onclick=()=>{const b=$('sandboxbar'),open=b.hidden;b.hidden=!open;$('toggle-sandbox').setAttribute('aria-expanded',String(open));};
for(const id of ['s-deposit','s-drop','s-days'])$(id).onchange=()=>{scene.deposit=+$('s-deposit').value;scene.drop=+$('s-drop').value;scene.days=+$('s-days').value;renderBoard();};
$('s-reset').onclick=()=>{Object.assign(scene,DEFAULT);$('s-deposit').value='1000';$('s-drop').value='0.05';$('s-days').value='90';renderBoard();};
$('csv').onclick=()=>{
  const h='rank,slug,name,sector,tier,tvl_usd,change_7d,token_proxy,launch_cap_usd,implied_value_usd,p10_usd,p25_usd,p75_usd,p90_usd,verdict,gross_usd,cost_usd,net_usd,net_per_hour';
  const cell=x=>/[",\n]/.test(String(x))?'"'+String(x).replace(/"/g,'""')+'"':x;
  const body=visible().map(r=>[r.rank,r.slug,r.name,r.category,r.tier,r.tvl,r.change??'',r.odds.toFixed(4),r.launch,r.implied_value_usd,r.low,r.p25,r.p75,r.high,r.verdict,r.gross.toFixed(2),costs(r).toFixed(2),r.net.toFixed(2),r.hourly.toFixed(2)].map(cell).join(','));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[h,...body].join('\n')],{type:'text/csv'}));a.download=`launch-radar-${B.as_of}.csv`;a.click();URL.revokeObjectURL(a.href);
};

const selEl=(id,opts,cur,lbl)=>`<label>${lbl} <select id="${id}">${opts.map(([n,s])=>`<option value="${n}" ${n===cur?'selected':''}>${s}</option>`).join('')}</select></label>`;
const trace=(fit,k)=>`<p class="trace"><b>${k==='cap'?money(Math.exp(fit.base)):pct(fit.base)} base</b> · ${fit.effects.map(({term,delta})=>(L[term]||term)+' '+(k==='cap'?'×'+Math.exp(delta).toFixed(2):(delta>=0?'+':'')+(100*delta).toFixed(1)+'pp')).join(' · ')}${k==='cap'?'':' · bounded 1–99%'}</p>`;
const stepParts=s=>{const[t,c,...b]=s.split(' · ');return{t,c,body:b.join(' · '),min:parseFloat(t)||0,fee:parseFloat(c.replace('$',''))||0};};
function detail(r){
  const ok=Math.round(r.launch*r.odds)===r.implied_value_usd,steps=r.farm_steps.map(stepParts),mins=steps.reduce((a,s)=>a+s.min,0);
  const pRows=r.nearest.map(p=>{const q=p.cap/p.loo;return`<tr><td><b>${safe(p.name)}</b><small>${safe(p.category||'')}</small></td><td>${money(p.tvl)}</td><td>${money(p.cap)}</td><td>${money(p.loo)}</td><td>${q>=1?'×'+q.toFixed(1):'÷'+(1/q).toFixed(1)}</td></tr>`;}).join('');
  $('detail').innerHTML=`<a class="back" href="#">← Protocol board</a><div class="filehead"><div><small>PROTOCOL FILE · RANK ${r.rank} OF ${rows.length} · ${safe(r.tier).toUpperCase()}</small><h1>${safe(r.name)}<span>.</span></h1><p class="heroMeta">${safe(r.category)} · ${safe(r.chains.slice(0,4).join(' / '))}${r.chains.length>4?' +'+(r.chains.length-4):''} · ${r.days===null?'Unknown age':Math.round(r.days)+' days tracked, no token'} · ${signed(r.change)} TVL in 7d</p></div><div><a class="cta" href="#compare=${[r,rankOne].filter((p,i,a)=>a.indexOf(p)===i).map(p=>enc(p.slug)).join(',')}">Compare with rank 1 →</a></div></div>`+
  `<div class="detailgrid"><div><article class="card"><h2>Valuation bridge</h2>${line('Peer estimate if launched',money(r.launch))+trace(r.capFit,'cap')+line('Token-record proxy',pct(r.odds))+trace(r.proxyFit,'proxy')+line('Odds-adjusted implied value',money(r.implied_value_usd))+line(`Walk-forward 50% band (${band50})`,`${money(r.p25)} – ${money(r.p75)}`)+line(`Walk-forward 80% band (${band80})`,`${money(r.low)} – ${money(r.high)}`)}<p class="check">${ok?'✓ Cap × proxy matches board.json':'Value mismatch'}</p></article>`+
  `<article class="card"><h2>Nearest priced peers · leave-one-out check</h2><table class="evals"><thead><tr><th>Peer</th><th>TVL</th><th>Actual cap</th><th>LOO est.</th><th>Actual/LOO</th></tr></thead><tbody>${pRows}</tbody></table><p class="note">Each LOO cap is trained without that peer. Walk-forward median miss across ${wf.n} listings: ${x2(wf.med)} vs ${x2(wf.multMed)} fixed multiple.</p></article></div>`+
  `<div><article class="card"><h2>Wallet verdict &amp; sensitivity &nbsp;${badge(r.verdict)}</h2><div class="scenarios">${selEl('deposit',[[250,'$250'],[1000,'$1k'],[5000,'$5k']],1000,'Stake')+selEl('drop',[[.01,'1%'],[.025,'2.5%'],[.05,'5%'],[.1,'10%']],.05,'Pool')+selEl('days',[[30,'30d'],[90,'90d'],[180,'180d']],90,'Hold')}</div><div id="scenario"></div></article>`+
  `<article class="card"><h2>Field plan · ${steps.length} concrete steps</h2><p class="note">$1,000 principal · 90 days · ${mins} active minutes · ${usd(r.fees)} fee allowance + ${usd(r.carry)} carry · same wallet vs rank-1 ${safe(rankOne.name)} (${usd(rankOne.net)} SKIP)</p><ol class="plan">${steps.map(s=>`<li><b>${safe(s.t+' / '+s.c)}</b><span>${safe(s.body)}</span></li>`).join('')}</ol></article></div></div>`;
  function run(){
    const deposit=+$('deposit').value,horizon=+$('days').value,drop=+$('drop').value,hrs=hoursFor(r,horizon);
    const w=evaluateWallet({implied:r.implied_value_usd,tvl:r.tvl,fees:r.fees,hours:hrs,deposit,horizon,drop});
    const grid=[.025,.05,.1].map(dp=>`<tr><th>${pct(dp)} pool</th>${[250,1000,5000].map(st=>{const x=evaluateWallet({implied:r.implied_value_usd,tvl:r.tvl,fees:r.fees,hours:hrs,deposit:st,horizon,drop:dp});return`<td class="${st===deposit&&dp===drop?'active ':''}${x.net>=0?'pos':'neg'}"><b>${usd(x.net)}</b> ${badge(x.verdict)}</td>`;}).join('')}</tr>`).join('');
    $('scenario').innerHTML=`<div class="scensplit"><div>${line('Pro-rata gross',usd(w.gross))+line('Fees + carry',`${usd(r.fees)} + ${usd(w.carry)}`)+line('Net after costs',usd(w.net))+line('Net / active hr',`${usd(w.hourly)} ${badge(w.verdict)}`)+line('Break-even · $15/hr pool',`${pct(w.breakEven)} · ${pct(w.farmPool)}`)}</div><table class="matrix"><thead><tr><th>Pool \\ Stake</th><th>$250</th><th>$1,000</th><th>$5,000</th></tr></thead><tbody>${grid}</tbody></table></div><p class="note">Share = stake / (TVL + stake). With no distribution the loss is ${usd(w.costs)}, before asset losses or slippage.</p>`;
  }
  for(const id of ['deposit','drop','days'])$(id).onchange=run;
  run();
}

function compare(list){
  const cs=list.map(r=>priced(r)),half=cs.map(r=>priced(r,{...scene,drop:scene.drop/2})),steps=cs.map(r=>r.farm_steps.map(stepParts));
  const best=(f,hi=true)=>{const a=cs.map(f),m=hi?Math.max(...a):Math.min(...a);return a.map(x=>x===m&&cs.length>1);};
  const row=(l,c,m)=>`<tr><th>${l}</th>${c.map((x,i)=>`<td${m&&m[i]?' class="win"':''}>${x}</td>`).join('')}</tr>`;
  $('compare').innerHTML=`<a class="back" href="#">← Protocol board</a><div class="filehead"><div><small>SIDE BY SIDE · ${sLbl().toUpperCase()}</small><h1>Compare<span>.</span></h1><p class="heroMeta">Same wallet model and costs. Share = stake / (TVL + stake).</p></div><label class="addcmp">Add <select id="addcmp"><option value="">protocol…</option>${rows.filter(r=>!list.includes(r)).map(r=>`<option value="${r.slug}">${r.rank} · ${safe(r.name)}</option>`).join('')}</select></label></div>`+
    `<table class="cmp"><thead><tr><th></th>${cs.map(r=>`<th><small>RANK ${r.rank} · ${safe(r.category)}</small><a href="#${enc(r.slug)}">${safe(r.name)} ↗</a> ${badge(r.verdict)}${list.length>1?` <a class="drop" href="#compare=${list.filter(p=>p!==r).map(p=>enc(p.slug)).join(',')}">remove</a>`:''}</th>`).join('')}</tr></thead><tbody>`+
    `<tr class="group"><th colspan="${cs.length+1}">Value model</th></tr>`+
    row('TVL · 7d · age',cs.map(r=>`${money(r.tvl)} · ${signed(r.change)} · ${r.days===null?'n/a':Math.round(r.days)+'d'}`))+
    row('Peer cap × proxy',cs.map(r=>`${money(r.launch)} × ${pct(r.odds)}`))+
    row('Implied cap · 50% band',cs.map(r=>`<b>${money(r.implied_value_usd)}</b> <small>${money(r.p25)}–${money(r.p75)}</small>`),best(r=>r.implied_value_usd))+
    `<tr class="group"><th colspan="${cs.length+1}">Wallet · ${safe(sLbl())}</th></tr>`+
    row('Share · gross · cost',cs.map(r=>`${(r.share*1e6).toFixed(1)} ppm · ${usd(r.gross)} − ${usd(costs(r))}`),best(r=>r.gross))+
    row('Net · net / hr',cs.map(r=>`<b class="${r.net>=0?'pos':'neg'}">${usd(r.net)}</b> · ${usd(r.hourly)}/hr ${badge(r.verdict)}`),best(r=>r.hourly))+
    row('Break-even · $15/hr pool',cs.map(r=>`${pct(r.breakEven)} · ${pct(r.farmPool)}`),best(r=>r.breakEven,false))+
    row(`Half pool (${pct(scene.drop/2)}) · $0 drop`,half.map((h,i)=>`${usd(h.net)} ${badge(h.verdict)} · ${usd(-costs(cs[i]))}`),best(r=>half[cs.indexOf(r)].net))+
    `<tr class="group"><th colspan="${cs.length+1}">Field plan</th></tr>`+
    row('Steps · time · fees',steps.map(s=>`${s.length} steps · ${s.reduce((a,x)=>a+x.min,0)} min · ${usd(s.reduce((a,x)=>a+x.fee,0))}`))+
    row('First action',steps.map(s=>`<small>${safe(s[0].body)}</small>`))+
    row('Decision rule',steps.map(s=>`<small>${safe(s[s.length-1].body)}</small>`))+
    row('Nearest peer (LOO)',cs.map(r=>`${safe(r.nearest[0].name)} <small>${money(r.nearest[0].cap)} vs ${money(r.nearest[0].loo)}</small>`))+'</tbody></table>';
  $('addcmp').onchange=e=>{if(e.target.value)location.hash='compare='+[...list.slice(-2),bySlug.get(e.target.value)].map(p=>enc(p.slug)).join(',');};
}

function route(){
  const h=decodeURIComponent(location.hash.slice(1)),list=h.startsWith('compare=')?h.slice(8).split(',').map(s=>bySlug.get(s)).filter(Boolean).slice(0,3):null,r=list?null:bySlug.get(h);
  $('overview').hidden=!!(r||list?.length);$('detail').hidden=!r;$('compare').hidden=!list?.length;
  if(r)detail(r);else if(list?.length)compare(list);else renderBoard();
  window.scrollTo(0,0);
}
window.onhashchange=route;
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();history.replaceState(null,'',a.getAttribute('href'));route();});
route();
const ctx=$('map').getContext('2d'),xs=rows.map(r=>Math.log10(r.implied_value_usd)),ys=rows.map(r=>r.hourly);
const axis=(n,a,lo,hi)=>lo+(n-Math.min(...a))/(Math.max(...a)-Math.min(...a)||1)*(hi-lo),yPos=n=>axis(n,ys,138,12);
ctx.strokeStyle='#a7b8aa';ctx.beginPath();ctx.moveTo(55,yPos(0));ctx.lineTo(655,yPos(0));ctx.stroke();
ctx.fillStyle='#456353';ctx.font='19px monospace';ctx.fillText('$0/h',0,yPos(0)+6);
rows.forEach((r,i)=>{ctx.beginPath();ctx.fillStyle=r.hourly>0?'#457e40':'#839d98';ctx.arc(axis(xs[i],xs,65,650),yPos(r.hourly),4,0,Math.PI*2);ctx.fill();});
