// Budgets are ceilings chosen for this research workflow, never protocol fee quotes.
type Subject = { name: string, slug: string, category: string | null, chains: string[] };
function workflow(p: Subject): [string,string] {
  const c = p.category || '';
  if (c === 'Risk Curators') return [
    'Trace one mandate from the curator directory to its host vault. Match the manager address, underlying asset and current allocation cap.',
    'Preview a small supply and redemption on the host. Record queue depth, idle liquidity and curator fees before deciding whether to fund it.'];
  if (/RWA|CeDeFi|OTC|Card Issuer/.test(c)) return [
    'Read the issuer’s eligibility and redemption terms. Record jurisdiction, minimum subscription, custody arrangement and settlement days.',
    'Request a subscription and exit quote only if eligible. If minimums exceed the test budget, log the terms and follow the next reporting date without funding.'];
  if (/Dexs|Liquidity Manager/.test(c)) return [
    'Choose a liquid pair and request two opposite quotes of equal size. Compare minimum received, pool fee and price impact for the round trip.',
    'Preview the smaller leg in the wallet. If both legs fit the budget, execute one genuine swap and reconcile the balance against its receipt.'];
  if (/Lending|CDP|Collateral Markets/.test(c)) return [
    'Inspect one supported collateral market. Record supply capacity, available withdrawals, liquidation threshold and oracle before opening a preview.',
    'Preview a supply-only position and its withdrawal. Keep borrowing disabled. Skip the market if exit liquidity or the redemption path is unclear.'];
  if (/Derivatives|Trading|Prediction|Options|Leveraged/.test(c)) return [
    'Inspect a market for spread, expiry or funding interval. Price both entry and exit and write down what event would settle the position.',
    'Use an order preview or paper position first. Record collateral at risk and estimated close-out cost. Skip leverage or a live trade if the risk exceeds the test budget.'];
  if (/Chain|Payments/.test(c)) return [
    'Inspect the network wallet’s payment preview. Confirm the destination network, recipient and smallest useful transfer, then note its fee and finality estimate.',
    'If supported, make one low-value transfer to a second address you control. Compare the actual credited amount and settlement time against the preview.'];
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

export function fieldPlan(p: Subject) {
  const chain = p.chains[0] || 'the documented deployment';
  const [inspect, preview] = workflow(p);
  return [
    'Allow 5 min · $0. Find ' + p.name + ' through its official directory, verify its deployment on ' + chain + ', and check whether it currently publishes any participation terms.',
    'Research · 10 min · $0. ' + inspect,
    'Test · 10–15 min. ' + preview + ' Personal ceiling: $25 principal and $2 total fees. Use the current quote.',
    'Review in 7 days · 5 min · $0. Revisit ' + p.name + ' announcements. Compare the terms with your dated quote or receipt before repeating any activity.'
  ];
}
