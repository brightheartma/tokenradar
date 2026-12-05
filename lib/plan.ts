// Budgets are ceilings chosen for this research workflow, never protocol fee quotes.
type Subject = { name: string, slug: string, category: string | null, chains: string[] };
function workflow(p: Subject): [string,string] {
  const c = p.category || '';
  if (/Yield Aggregator|Yield|Onchain Capital Allocator/.test(c)) return [
    'Open one strategy sheet. Trace the underlying asset, strategy operator and fee recipients. Check whether a deposit reaches the strategy directly or buys a transferable receipt.',
    'Quote mint and redeem for the same vault share amount. Record the share price, available cash, exit queue and any performance fee; stop if the position cannot be unwound.'];
  if (c === 'Basis Trading') return [
    'Identify the spot asset and hedge venue. Record the latest funding interval, custody terms and how a hedge shortfall is allocated to depositors.',
    'Simulate a redemption after one negative funding period. Check settlement delay and exit spread before committing any principal.'];
  if (c === 'Risk Curators') return [
    'Trace one mandate from the curator directory to its host vault. Match the manager address, underlying asset and current allocation cap.',
    'Preview a small supply and redemption on the host. Record queue depth, idle liquidity and curator fees before deciding whether to fund it.'];
  if (/RWA|CeDeFi|OTC|Card Issuer/.test(c)) return [
    'Read the issuer’s eligibility and redemption terms. Record jurisdiction, minimum subscription, custody arrangement and settlement days.',
    'Request a subscription and exit quote only if eligible. If minimums exceed the test budget, log the terms and follow the next reporting date without funding.'];
  if (/Dexs|Liquidity Manager/.test(c)) return [
    'Choose a liquid pair and request two opposite quotes of equal size. Compare minimum received, pool fee and price impact for the round trip.',
    'Preview the smaller leg in the wallet. Record minimum received for both legs and compare the combined loss against the fee allowance.'];
  if (/Lending|CDP|Collateral Markets/.test(c)) return [
    'Inspect one supported collateral market. Record supply capacity, available withdrawals, liquidation threshold and oracle before opening a preview.',
    'Preview a supply-only position and its withdrawal. Keep borrowing disabled. Skip the market if exit liquidity or the redemption path is unclear.'];
  if (/Derivatives|Trading|Prediction|Options|Leveraged/.test(c)) return [
    'Inspect a market for spread, expiry or funding interval. Price both entry and exit and write down what event would settle the position.',
    'Use an order preview or paper position first. Record collateral at risk and estimated close-out cost. Skip leverage or a live trade if the risk exceeds the test budget.'];
  if (/Chain|Payments/.test(c)) return [
    'Inspect the network wallet’s payment preview. Confirm the destination network, recipient and smallest useful transfer, then note its fee and finality estimate.',
    'Preview a low-value payment you already need to make. Compare the actual credited amount and settlement time against the preview.'];
  if (/Staking|Restaking|Incentives/.test(c)) return [
    'Read delegation terms and identify the supported collateral, withdrawal delay, operator commission and any penalties before connecting a wallet.',
    'Preview delegation and exit together. Record how the cooldown starts and where to reclaim funds. Stay read-only when the exit window exceeds your time horizon.'];
  if (c === 'Insurance') return [
    'Review a sample policy, coverage exclusions, premium and claims window. Identify the exact contract or event that triggers coverage.',
    'Request a quote for an exposure you actually hold. Save the expiry and claims procedure, and skip purchase if the policy does not cover that exposure.'];
  return [
    'Identify the supported instrument in the product documentation. Check the underlying asset, permission requirements, fee schedule and how redemption works.',
    'Open its deposit or subscription preview, then check a matching exit quote. Record the minimum, lock period and amount recoverable before allocating capital.'];
}

export function fieldPlan(p: Subject & {tvl_usd:number,change_7d:number|null}, days:number|null, implied:number) {
  const chain=p.chains[0] || 'the documented network';
  const [inspect,preview]=workflow(p);
  const reviews=3, horizon=90, deposit=1000, drop=.05;
  const legFee=chain==='Ethereum'?4:1; // Scenario allowances, never live quotes
  const minutes=[4,5,7,6,4,5,3,reviews*3,4,3];
  const hours=minutes.reduce((a,b)=>a+b)/60;
  const fees=legFee*2, carry=deposit*.04*horizon/365;
  const gross=implied*drop*deposit/(p.tvl_usd+deposit);
  const net=gross-fees-carry, hourly=net/hours;
  const verdict=hourly>=15?'FARM':hourly>=5?'THIN':net>0?'MARGINAL':'SKIP';
  const share=(deposit/(p.tvl_usd+deposit)*1000000).toFixed(2);
  const drift=p.change_7d===null?'No weekly TVL reading. Obtain a fresh liquidity quote before sizing.':
    p.change_7d < -10?'Weekly TVL fell '+Math.abs(p.change_7d).toFixed(1)+'%. Stress the withdrawal quote at half the displayed depth.':
    p.change_7d > 10?'Weekly TVL rose '+p.change_7d.toFixed(1)+'%. Reprice dilution if inflows persist.':
    'Weekly TVL moved '+p.change_7d.toFixed(1)+'%. Compare available cash with the prior review.';
  const steps=[
    'Find '+p.name+' in its official directory. Match the deployment on '+chain+' and save its contract address.',
    'Check published eligibility, location and minimum size. Stop if the $1,000 scenario is ineligible or no retail route exists.',
    inspect, preview,
    'The test stake represents '+share+' ppm of protocol TVL. Compare exit capacity to the proposed $1,000. Snapshot TVL is $'+p.tvl_usd.toLocaleString('en-US')+' across '+p.chains.length+' listed networks; verify liquidity on '+chain+' separately.',
    (verdict==='SKIP'?'Keep the '+chain+' entry on paper; modeled costs exceed proceeds.':'Simulate entry on '+chain+' and stop if the live quote exceeds the fee allowance.')+' '+drift,
    'Save the quote or receipt, asset amount and approval limit. Record the tracking age ('+(days===null?'unknown':days+' days')+') separately from any campaign start date.',
    'At days 30, 60 and 90, spend three minutes checking terms and withdrawal capacity. Close the scenario early if eligibility changes.',
    'Preview withdrawal and revoke unused approvals. Reconcile returned principal against the receipt and record actual fees.',
    verdict+' at the stated assumptions. Compare realized costs with the modeled $'+net.toFixed(2)+' net. With no distribution the modeled loss is $'+(carry+fees).toFixed(2)+' before asset losses.'
  ];
  return {deposit,drop,horizon,fees,carry,gross,net,hourly,hours,verdict,
    farm_steps:steps.map((s,i)=>minutes[i]+' min · $'+(i===5||i===8?legFee:0)+' · '+s)};
}
