export type Protocol = {
  name: string, slug: string, category: string | null, chains: string[], tvl_usd: number,
  change_7d: number | null, listed_at: string | null, mcap_usd: number | null,
  symbol: string | null, gecko_id: string | null
};
export const recorded = (p: Protocol) => Boolean(p.symbol || p.gecko_id || p.mcap_usd !== null);
export const age = (p: Protocol, date: string) => p.listed_at ? Math.max(0, (Date.parse(date) - Date.parse(p.listed_at)) / 86400000) : null;
type Kind = 'value' | 'odds';
type Term = 'size' | 'growth' | 'age' | 'sector' | 'network' | 'reach' | 'peers' | 'sectorSize';
type Observation = ReturnType<typeof observe>;
const mean = (values:number[]) => values.reduce((a,b)=>a+b,0)/values.length;
function median(values:number[]) {
  const s=[...values].sort((a,b)=>a-b), mid=Math.floor(s.length/2);
  return s.length%2?s[mid]:(s[mid-1]+s[mid])/2;
}
function observe(p:Protocol,date:string,kind:Kind) {
  const days=age(p,date);
  return {date:p.listed_at, size:Math.log10(p.tvl_usd), growth:p.change_7d===null?null:Math.asinh(p.change_7d/10),
    age:days===null?null:Math.log1p(days), sector:p.category, network:p.chains[0]??null,
    reach:Math.log1p(p.chains.length),y:kind==='value'?Math.log(p.mcap_usd!):Number(recorded(p))};
}
// Fit each adjustment to the remaining residual. Bound the influence of extreme peer caps.
function fit(train:Observation[],terms:Term[],kind:Kind) {
  const y=train.map(x=>x.y);
  const base=kind==='value'?median(y):mean(y), residual=y.map(v=>v-base);
  const adjustments:((x:Observation)=>number)[]=[];
  for(const term of terms){
    let adjust:(x:Observation)=>number;
    if(term==='sectorSize'){
      const groups=new Map<string,number[]>();
      for(const row of train){
        const key=row.sector??'';
        const group=groups.get(key)??[];
        group.push(row.size);
        groups.set(key,group);
      }
      const global=median(train.map(row=>row.size));
      const centers=new Map([...groups].map(([key,values])=>[key,
        (median(values)*values.length+global*5)/(values.length+5)]));
      const relative=(row:Observation)=>Math.max(-2,Math.min(2,row.size-(centers.get(row.sector??'')??global)));
      const coords=train.map(relative), center=mean(coords);
      const slope=coords.reduce((sum,x,i)=>sum+(x-center)*residual[i],0)/
        (8+coords.reduce((sum,x)=>sum+(x-center)**2,0));
      adjust=row=>slope*(relative(row)-center);
    }else if(term==='peers'){
      // Smooth local residuals by TVL and category. Shrink sparse neighborhoods toward zero.
      const prior=[...residual];
      adjust=x=>{
        let total=0,weight=4;
        train.forEach((p,i)=>{
          const w=Math.exp(-Math.abs(p.size-x.size))*(p.sector===x.sector?1:.15);
          total+=w*Math.max(-3,Math.min(3,prior[i]));weight+=w;
        });
        return total/weight;
      };
    }else if(term==='sector'||term==='network'){
      const groups=new Map<string,number[]>();
      train.forEach((x,i)=>{const key=x[term];if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(residual[i]);}});
      const offsets=new Map([...groups].map(([key,values])=>[key,(kind==='value'?median(values):mean(values))*values.length/(values.length+5)]));
      adjust=x=>offsets.get(x[term]??'')??0;
    }else{
      const values=train.flatMap(x=>x[term]===null?[]:[x[term]!]);
      const center=median(values), scale=Math.max(.15,median(values.map(v=>Math.abs(v-center)))*1.4826);
      const standard=(x:Observation)=>Math.max(-2.5,Math.min(2.5,((x[term]??center)-center)/scale));
      const coords=train.map(standard), average=mean(coords);
      const slope=coords.reduce((a,v,i)=>a+(v-average)*(kind==='value'?Math.max(-2.5,Math.min(2.5,residual[i])):residual[i]),0)/
        (8+coords.reduce((a,v)=>a+(v-average)**2,0));
      adjust=x=>slope*(standard(x)-average);
    }
    train.forEach((x,i)=>residual[i]-=adjust(x));
    adjustments.push(adjust);
  }
  const predict=(x:Observation)=>{
    const prediction=base+adjustments.reduce((sum,f)=>sum+f(x),0);
    return kind==='value'?prediction:Math.max(.01,Math.min(.99,prediction));
  };
  return Object.assign(predict, {
    explain:(row:Observation)=>({
      base, effects:terms.map((term,index)=>({term,delta:adjustments[index](row)}))
    })
  });
}
function calibrate(pool:Protocol[],kind:Kind,date:string) {
  const all=pool.map(p=>observe(p,date,kind));
  const ordered=all.filter(x=>x.date).sort((a,b)=>a.date!.localeCompare(b.date!));
  const cutoff=ordered[Math.floor(ordered.length*.75)].date!;
  const dev=ordered.filter(p=>p.date!<cutoff),test=ordered.filter(p=>p.date!>=cutoff);
  const boundary = (fraction:number) => dev[Math.floor(dev.length * fraction)].date!;
  const starts = [boundary(.45), boundary(.72)];
  const folds = starts.map((start, index) => {
    const end = starts[index + 1] ?? cutoff;
    return {
      train:dev.filter(row => row.date! < start),
      test:dev.filter(row => row.date! >= start && row.date! < end)
    };
  });
  function errors(training:Observation[], evaluation:Observation[], terms:Term[]) {
    const predict = fit(training, terms, kind);
    return evaluation.map(row => row.y - predict(row));
  }
  const loss = (misses:number[]) => mean(misses.map(miss =>
    kind === 'value' ? Math.abs(miss) : miss * miss));
  // House-style baseline: one fixed cap/TVL multiple (the training median), no other terms.
  const multiple = (training:Observation[], evaluation:Observation[]) => {
    const k = median(training.map(row => row.y - row.size * Math.LN10));
    return loss(evaluation.map(row => row.y - row.size * Math.LN10 - k));
  };
  const scores = (terms:Term[]) => folds.map(fold =>
    loss(errors(fold.train, fold.test, terms)));
  const baseline = scores([]);
  const terms:Term[] = [];
  const accepted:{term:Term, scores:number[]}[] = [];
  const tested:{term:Term, scores:number[], kept:boolean}[] = [];
  let best = baseline;
  const sequence:Term[] = ['size', 'growth', 'age', 'sector', 'network', 'reach', 'peers', 'sectorSize'];
  for (const term of sequence) {
    const candidate = scores([...terms, term]);
    const ok = !candidate.some((score, index) => score >= best[index]);
    tested.push({ term, scores:candidate, kept:ok });
    if (!ok) continue;
    terms.push(term);
    accepted.push({ term, scores:candidate });
    best = candidate;
  }
  const quant=(a:number[],p:number)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.floor(p*(s.length-1))))];};
  const summarize=(m:number[],b:number[],f:number[])=>{
    const aM=m.map(Math.abs),aB=b.map(Math.abs),aF=f.map(Math.abs);
    const p10=quant(m,.10),p25=quant(m,.25),p75=quant(m,.75),p90=quant(m,.90);
    return {n:m.length,med:median(aM),geo:mean(aM),baseMed:median(aB),baseGeo:mean(aB),multMed:median(aF),multGeo:mean(aF),
      p10,p25,p75,p90,within3x:aM.filter(e=>e<=Math.log(3)).length,
      in50:m.filter(e=>e>=p25&&e<=p75).length,in80:m.filter(e=>e>=p10&&e<=p90).length};
  };
  let wf:ReturnType<typeof summarize>|null=null, looStats:ReturnType<typeof summarize>|null=null;
  if(kind==='value'){
    const run=(pairs:[Observation[],Observation][])=>{
      const m:number[]=[],b:number[]=[],f:number[]=[];
      for(const [tr,row] of pairs){
        m.push(row.y-fit(tr,terms,kind)(row));
        b.push(row.y-median(tr.map(r=>r.y)));
        f.push(row.y-(row.size*Math.LN10+median(tr.map(r=>r.y-r.size*Math.LN10))));
      }
      return summarize(m,b,f);
    };
    wf=run(ordered.slice(15).map((row,i)=>[ordered.slice(0,i+15),row]));
    looStats=run(all.map((row,i)=>[all.filter((_,j)=>j!==i),row]));
  }
  const lo = wf ? wf.p10 : 0, hi = wf ? wf.p90 : 0, q25 = wf ? wf.p25 : 0, q75 = wf ? wf.p75 : 0;
  const held=errors(dev,test,terms);
  const fitted=fit(all,terms,kind);
  const hits=(residuals:number[])=>residuals.filter(error=>error>=lo && error<=hi).length;
  // Score missing-date peers with a dated-only fit. Their chronology is unknown.
  const undated=all.filter(row=>!row.date);
  const undatedErrors=errors(ordered,undated,terms);
  const metrics={
    terms,accepted,tested,cutoff,n:test.length,loss:loss(held),base:loss(errors(dev,test,[])),
    coverage:hits(held)/test.length,lo,hi,q25,q75,wf,loo:looStats,baseline,folds:best,foldN:folds.map(f=>f.test.length),
    undated:{n:undated.length,loss:loss(undatedErrors),base:loss(errors(ordered,undated,[])),hits:hits(undatedErrors)},
    multiple:kind==='value'?{
      held:multiple(dev,test), undated:multiple(ordered,undated),
      folds:folds.map(f=>multiple(f.train,f.test))
    }:null
  };
  return {
    metrics,lo,hi,q25,q75,
    predict:(p:Protocol)=>fitted(observe(p,date,kind)),
    explain:(p:Protocol)=>fitted.explain(observe(p,date,kind))
  };
}
export function models(pool:Protocol[],date:string) {
  const priced=pool.filter(p=>p.mcap_usd!==null && p.mcap_usd>0);
  const value=calibrate(priced,'value',date), odds=calibrate(pool,'odds',date);
  const obs=priced.map(p=>observe(p,date,'value'));
  // Leave-one-out estimate for each priced peer so detail views show out-of-sample peer accuracy.
  const peerLoo=new Map(priced.map((p,i)=>[p.slug,Math.round(Math.exp(fit(obs.filter((_,j)=>j!==i),value.metrics.terms,'value')(obs[i])))]));
  return {priced,peerLoo,value,odds};
}
