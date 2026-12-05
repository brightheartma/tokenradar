import evaluateWallet from '../dashboard/wallet.js';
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
  if (c === 'Liquidity Manager') return [
    'Open a managed position preview and identify both pool assets, the price range and the management fee. Record who controls rebalancing.',
    'Preview withdrawal in each asset. Check the exit spread after a range breach and whether fees cover that loss before depositing.'];
  if (c === 'Dexs') return [
    'Choose a liquid pair and request two opposite quotes of equal size. Compare minimum received, pool fee and price impact for the round trip.',
    'Preview the smaller leg in the wallet. Record minimum received for both legs and compare the combined loss against the fee allowance.'];
  if (c==='CDP') return [
    'Open the collateral and debt preview. Record the mint fee, collateral ratio and redemption terms. Check whether holding the stable asset qualifies independently of minting it.',
    'Compare the unlevered acquisition and redemption quotes. If participation requires opening debt, close the preview and leave the position on paper.'];
  if (/Lending|Collateral Markets/.test(c)) return [
    'Inspect one supported collateral market. Record supply capacity, available withdrawals, liquidation threshold and oracle before opening a preview.',
    'Preview a supply-only position and its withdrawal. Keep borrowing disabled. Skip the market if exit liquidity or the redemption path is unclear.'];
  if (/Derivatives|Trading|Prediction|Options|Leveraged/.test(c)) return [
    'Inspect a market for spread, expiry or funding interval. Price both entry and exit and write down what event would settle the position.',
    'Use an order preview or paper position first. Record collateral at risk and estimated close-out cost. Skip leverage or a live trade if the risk exceeds the test budget.'];
  if (c === 'Payments') return [
    'Estimate the fee and receiving capacity for one payment you already need to make. Check whether the recipient, sender or routing operator receives any program credit.',
    'Compare the payment quote with the cost of returning the balance. Do not count transfer volume as a deposit without published eligibility terms.'];
  if (c === 'Chain') return [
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

function eligibilityCheck(category:string|null) {
  switch (category) {
    case 'Dexs':
    case 'Liquidity Manager':
      return 'Check whether the program credits holding liquidity or swap volume. Use the pro-rata estimate only for qualifying liquidity.';
    case 'Payments':
    case 'Chain':
      return 'Read the credit rules for balances, payments and fees. Transfer volume alone cannot establish a qualifying deposit.';
    case 'Risk Curators':
      return 'Confirm the host vault credits the depositor directly. Curator compensation alone gives the wallet no entitlement.';
    case 'CDP':
      return 'Distinguish collateral supplied, debt minted and stablecoins held. Verify which balance the eligibility terms credit.';
    default:
      return 'Verify who receives distribution credit and which balance counts. If the terms give no answer, treat the position as paper only.';
  }
}

function liquidityCheck(change:number|null) {
  if (change === null) return 'No weekly observation. Obtain two fresh exit quotes before sizing.';
  const move = Math.abs(change).toFixed(1) + '%';
  if (change < -10) return 'TVL fell ' + move + ' this week. Recheck the exit at half the quoted depth.';
  if (change > 10) return 'TVL grew ' + move + ' this week. Recompute the deposit share after inflows.';
  return 'Weekly TVL moved ' + change.toFixed(1) + '%. Record withdrawable cash at each review.';
}
export function fieldPlan(p: Subject & {tvl_usd:number,change_7d:number|null}, days:number|null, implied:number) {
  const chain=p.chains[0] || 'the documented network';
  const [inspect,preview]=workflow(p);
  const deposit = 1000, horizon = 90, drop = 0.05;
  const legFee = chain === 'Ethereum' ? 4 : 1;
  const minutes = [4, 9, 8, 5, 5, 3, 9, 4, 3];
  const hours = minutes.reduce((total, step) => total + step, 0) / 60;
  const fees = 2 * legFee;
  const wallet = evaluateWallet({ implied, tvl:p.tvl_usd, fees, hours, deposit, horizon, drop });
  const { gross, costs, net, breakEven, halfNet, verdict } = wallet;
  const share = (wallet.share * 1_000_000).toFixed(2);
  const drift = liquidityCheck(p.change_7d);
  const steps=[
    'Match '+p.name+' to the documented deployment on '+chain+'. '+eligibilityCheck(p.category),
    'Compare the venue minimum with the $1,000 budget. Stop if the minimum is higher. '+inspect,
    preview,
    'Size the trial at '+share+' ppm of snapshot TVL across '+p.chains.length+' networks. Confirm $1,000 can exit on '+chain+'. '+drift,
    (verdict==='SKIP'?'Paper entry only.':'Simulate entry before funding.')+' Base gross $'+gross.toFixed(2)+' versus $'+costs.toFixed(2)+' in costs. The modeled allocation must reach '+(100*breakEven).toFixed(2)+'% of launch cap to break even.',
    'Save the quote, asset units and receipt or simulation ID. Record '+(days===null?'unknown tracking age':days+' days tracked')+' separately from any eligibility start date.',
    'At days 30, 60 and 90 update eligible TVL, fees and the exit quote. At the original share, a 5% pool needs $'+Math.ceil(wallet.requiredImpliedCap).toLocaleString('en-US')+' of implied cap for $15 per active hour. Recompute after dilution.',
    'Quote a full exit on '+chain+' and check the proceeds against principal. Budget $'+legFee+' for exit. Revoke unused approvals and log any extra fee.',
    'At day 90 compare the assumed 5% pool with the '+(100*wallet.farmPool).toFixed(2)+'% needed for $15 per active hour. A half pool leaves $'+halfNet.toFixed(2)+' net ('+wallet.halfVerdict+'); no distribution costs $'+costs.toFixed(2)+' before asset losses.'
  ];
  const farm_steps = steps.map((instruction, index) => {
    const leg = index === 4 || index === 7;
    const allowance = leg ? legFee : 0;
    return minutes[index] + ' min · $' + allowance + ' · ' + instruction;
  });
  return { deposit, drop, horizon, fees, hours, ...wallet, farm_steps };
}
