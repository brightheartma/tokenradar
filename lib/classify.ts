import {recorded,type Protocol} from './model.ts';
const productCategory = /bridge|liquid (re)?staking|restaked btc|^cex$/i;
const productName = /\b(wrapped|staked|staking|bridged|restaking|lst|lsd)\b|^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;
const secondaryProduct = /staking|wrapper|anchor btc|decentralized btc/i;
const relatedName = /v[0-9]+$|(?:^|[- ])v\d+\b|\bvaults?\b|\b(?:aflp|aveth|ftusd|fiusd|thbill)\b/i;
export function product(protocol:Protocol) {
  return productCategory.test(protocol.category ?? '') || productName.test(protocol.name);
}
function familyKeys(protocol:Protocol) {
  return [protocol.slug, protocol.name].map(label => label.toLowerCase().split(/[^a-z0-9]+/, 1)[0]);
}
export function classifier(protocols:Protocol[],watch:Set<string>){
const recordedFamilies = new Set(protocols
  .filter(recorded)
  .flatMap(familyKeys)
  .filter(key => key.length >= 3));

return function classify(protocol:Protocol) {
  if (product(protocol)) return 'Products';
  if (recorded(protocol)) return 'Recorded';
  if (watch.has(protocol.slug)) return 'Ranked';

  if (secondaryProduct.test(protocol.category ?? '')) return 'Products';
  const sharedFamily = familyKeys(protocol).some(key => recordedFamilies.has(key));
  if (sharedFamily || relatedName.test(protocol.slug)) return 'Related';
  return 'Ranked';
}
}

export function exclusionAudit(protocols:Protocol[], classify:(p:Protocol)=>string) {
  let supported=0, related=0, products=0;
  let top:{name:string,tvl:number,trigger:string}|null=null;
  for(const p of protocols){
    const lane=classify(p);
    if(lane!=='Products' && lane!=='Related') continue;
    if(recorded(p) || /bridge|^cex$|^liquid (re)?staking$|^restaked btc$|^stablecoin wrapper$/i.test(p.category??'') || /\bwrapped\b/i.test(p.name)){
      supported++;
      continue;
    }
    if(lane==='Related') related++; else products++;
    if(!top || p.tvl_usd>top.tvl){
      const trigger=lane==='Related'?p.slug.match(relatedName)?.[0]??'family key':p.name.match(productName)?.[0]??p.category??'category';
      top={name:p.name,tvl:p.tvl_usd,trigger};
    }
  }
  return {supported,related,products,top};
}
