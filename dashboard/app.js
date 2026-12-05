'use strict';
const data = window.FIELD_DATA;
const all = data.rows;
const el = id => document.getElementById(id);
const safe = v => String(v).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const usd = v => '$' + Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v);
const pct = v => v == null ? 'Unreported' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
const metric = (key,value) => '<div><label>'+safe(key)+'</label><strong class="num">'+safe(value)+'</strong></div>';
const count = all.filter(r=>r.watch).length;
el('stamp').textContent='SNAPSHOT  /  '+data.as_of+' UTC';
el('summary').innerHTML=metric('Ranked',all.length)+metric('Watchlist',count)+metric('Discovery',all.length-count);
for(const name of ['All sectors',...new Set(all.map(r=>r.category).sort())]) el('category').add(new Option(name,name));
function scatter(rows) {
  const canvas=el('plot'), width=canvas.clientWidth, height=canvas.clientHeight;
  if(!width) return;
  const dpr=window.devicePixelRatio || 1;
  canvas.width=width*dpr; canvas.height=height*dpr;
  const g=canvas.getContext('2d'); g.scale(dpr,dpr);
  const x=v=>60+(Math.log10(v)-6)*(width-78)/5;
  const y=v=>height-23-(Math.log10(v)-4)*(height-35)/6;
  g.font='10px monospace'; g.fillStyle='#cfdfd6'; g.strokeStyle='#436067';
  for(const [val,label] of [[1e5,'$100K'],[1e7,'$10M'],[1e9,'$1B']]){
    g.fillText(label,0,y(val)+3); g.beginPath();g.moveTo(51,y(val));g.lineTo(width-7,y(val));g.stroke();
  }
  for(const [val,label] of [[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B'],[1e10,'$10B TVL']])g.fillText(label,x(val)-14,height-4);
  for(const r of rows){g.fillStyle=r.watch?'#c7ed92':'#8ebcc0';g.beginPath();g.arc(x(r.tvl),y(r.implied_value_usd),r.watch?3.8:2.8,0,Math.PI*2);g.fill();}
}
function directory() {
  const query=el('query').value.trim().toLowerCase(),cat=el('category').value,scope=el('scope').value;
  const rows=all.filter(r=>(cat==='All sectors'||cat===r.category)&&(scope==='All protocols'||r.watch===(scope==='Watchlist'))&&(r.name+' '+r.slug+' '+r.chains.join(' ')).toLowerCase().includes(query));
  const order=el('order').selectedIndex;
  if(order===1)rows.sort((a,b)=>b.tvl-a.tvl);
  if(order===2)rows.sort((a,b)=>(b.change??-Infinity)-(a.change??-Infinity));
  if(order===3)rows.sort((a,b)=>a.name.localeCompare(b.name));
  el('matches').textContent=rows.length+' of '+all.length+' protocols  /  '+scope+'  /  '+cat;
  el('list').innerHTML=rows.map(r=>'<tr><td>'+String(r.rank).padStart(3,'0')+'</td><td><a href="#'+encodeURIComponent(r.slug)+'">'+safe(r.name)+'</a><small>'+safe(r.chains[0]||'Unreported')+' · '+(r.watch?'Watchlist':'Discovery')+'</small></td><td>'+safe(r.category)+'</td><td>'+usd(r.tvl)+'</td><td class="'+(r.change<0?'down':'up')+'">'+pct(r.change)+'</td><td><b>'+usd(r.implied_value_usd)+'</b></td><td>↗</td></tr>').join('')||'<tr><td colspan="7" class="empty">No matching protocols. Adjust a filter or search term.</td></tr>';
  scatter(rows);
}
function route() {
  const r=all.find(item=>'#'+encodeURIComponent(item.slug)===location.hash);
  el('detail').hidden=!r;el('overview').hidden=!!r;
  if(!r){directory();return;}
  const line=(key,value)=>'<div><span>'+key+'</span><b>'+value+'</b></div>';
  const range = usd(r.low_usd)+' – '+usd(r.high_usd);
  const ledger=line('Peer quartile scenarios',range)+line('Sector comparables',r.peers+' / '+data.peers+' total')+line('Blended market cap / TVL',r.multiple.toFixed(3)+'×')+line('7-day growth adjustment',r.growth.toFixed(3)+'×')+line('Tracking history adjustment',r.history.toFixed(3)+'×');
  el('detail').innerHTML='<a class="back" href="#">← Protocol directory</a><div class="kicker">FIELD NOTE / RANK '+r.rank+' / '+(r.watch?'WATCHLIST':'DISCOVERY')+'</div><h1>'+safe(r.name)+'</h1><p>'+safe(r.category)+'　·　'+safe(r.chains.join(' / ')||'Unreported chain')+'</p><div class="facts">'+metric('Implied market cap',usd(r.implied_value_usd))+metric('Locked value',usd(r.tvl))+metric('TVL · 7 days',pct(r.change))+metric('Tracking history',r.days==null?'Unknown':r.days+' days')+'</div><div class="detailgrid"><article class="paper"><label>PARTICIPATION</label><h2>Field plan</h2><ol>'+r.farm_steps.map(step=>'<li>'+safe(step)+'</li>').join('')+'</ol></article><article class="paper"><label>VALUATION</label><h2>How the estimate works</h2><div class="ledger">'+ledger+'</div><p class="note">The central estimate multiplies TVL by the blended median multiple and both adjustments. The range uses peer quartiles with the same adjustments. Sector estimates borrow eight observations’ weight from the full market.</p><p class="note" style="margin-top:12px">The range measures dispersion among peers. The snapshot records no token for this protocol. This estimates market cap if one launched under these conditions. Participation terms and rewards are unverified.</p></article></div>';
  window.scrollTo(0,0);
}
for(const id of ['category','scope','order'])el(id).addEventListener('change',directory);
el('query').addEventListener('input',directory);
window.addEventListener('resize',()=>{if(!el('overview').hidden)directory();});
window.addEventListener('hashchange',route);
route();
