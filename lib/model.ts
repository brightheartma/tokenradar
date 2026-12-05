export type Protocol = {
  name: string, slug: string, category: string | null, chains: string[], tvl_usd: number,
  change_7d: number | null, listed_at: string | null, mcap_usd: number | null,
  symbol: string | null, gecko_id: string | null
};
export const recorded = (p: Protocol) => Boolean(p.symbol || p.gecko_id || p.mcap_usd !== null);
export const age = (p: Protocol, date: string) => p.listed_at ? Math.max(0, (Date.parse(date) - Date.parse(p.listed_at)) / 86400000) : null;
const mean = (a: number[]) => a.reduce((sum,v) => sum+v,0) / a.length;
const median = (a: number[], q=0.5) => {
  const sorted = [...a].sort((a,b)=>a-b);
  return sorted[Math.floor((sorted.length-1)*q)];
};
type Kind = 'value' | 'odds';
const target = (p: Protocol,k: Kind) => k==='value' ? Math.log(p.mcap_usd!) : Number(recorded(p));
function estimate(train: Protocol[], p: Protocol, terms: string[], k: Kind, date: string) {
  const y=train.map(t=>target(t,k));
  const base=k==='value'?mean(y):(y.reduce((a,b)=>a+b,0)+1)/(y.length+2);
  const features = [
    ['size',(v:Protocol)=>Math.log(v.tvl_usd)],
    ['age',(v:Protocol)=>Math.log1p(age(v,date)??365)],
    ['growth',(v:Protocol)=>Math.asinh((v.change_7d??0)/10)]
  ] as const;
  let result=base;
  const residual=y.map(v=>v-base);
  for(const [term,f] of features) {
    if(!terms.includes(term)) continue;
    const x=train.map(f), center=mean(x);
    let xy=0,xx=8;
    for(let i=0;i<x.length;i++) {xy+=(x[i]-center)*residual[i];xx+=(x[i]-center)**2;}
    const slope=xy/xx;
    result+=slope*(f(p)-center);
    x.forEach((v,i)=>residual[i]-=slope*(v-center));
  }
  if(terms.includes('sector')){
    let sum=0,count=0;
    train.forEach((t,i)=>{if(t.category===p.category){sum+=residual[i];count++;}});
    result+=sum/(count+5);
  }
  return k==='value'?result:Math.max(.01,Math.min(.99,result));
}
function calibrate(pool: Protocol[],kind: Kind,date: string) {
  const ordered=pool.filter(p=>p.listed_at).sort((a,b)=>a.listed_at!.localeCompare(b.listed_at!));
  const cutoff=ordered[Math.floor(ordered.length*.75)].listed_at!;
  const dev=ordered.filter(p=>p.listed_at!<cutoff), test=ordered.filter(p=>p.listed_at!>=cutoff);
  const loo=dev.map(p=>[p,dev.filter(t=>t!==p)] as const);
  const forward=dev.map(p=>[p,dev.filter(t=>t.listed_at!<p.listed_at!)] as const).filter(([,t])=>t.length>=30);
  function loss(groups:typeof loo,terms:string[]) {
    return mean(groups.map(([p,t])=>{
      const err=target(p,kind)-estimate(t,p,terms,kind,date);
      return kind==='value'?Math.abs(err):err*err;
    }));
  }
  let terms:string[]=[];
  let a=loss(loo,terms),b=loss(forward,terms);
  for(const term of ['size','age','growth','sector']) {
    const next=[...terms,term], x=loss(loo,next),y=loss(forward,next);
    if(x<a && y<b){terms=next;a=x;b=y;}
  }
  const held=test.map(p=>[p,dev] as const);
  const errors=loo.map(([p,t])=>target(p,kind)-estimate(t,p,terms,kind,date));
  const lo=median(errors,.1), hi=median(errors,.9);
  const hits=test.filter(p=>{const e=target(p,kind)-estimate(dev,p,terms,kind,date);return e>=lo&&e<=hi;}).length;
  return {metrics:{terms,cutoff,n:test.length,loss:loss(held,terms),base:loss(held,[]),coverage:hits/test.length,loo:a,forward:b},
    lo,hi,predict:(p:Protocol)=>estimate(pool,p,terms,kind,date)};
}
export function models(pool:Protocol[],date:string) {
  const priced=pool.filter(p=>p.mcap_usd!==null && p.mcap_usd>0);
  return {priced,value:calibrate(priced,'value',date),odds:calibrate(pool,'odds',date)};
}
