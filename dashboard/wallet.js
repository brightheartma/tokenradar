// The browser loads this as a classic script so the dashboard also works from file://.
function evaluateWallet({ implied, tvl, fees, hours, deposit, horizon, drop }) {
  const share = deposit / (tvl + deposit);
  const gross = implied * drop * deposit / (tvl + deposit);
  const carry = deposit * 0.04 * horizon / 365;
  const costs = fees + carry;
  const net = gross - fees - carry;
  const hourly = net / hours;
  const breakEven = costs / (implied * share);
  const halfNet = gross / 2 - costs;
  // Each hurdle includes the same fees, carry and scheduled active time as the base plan.
  const farmPool = (costs + 15 * hours) / (implied * share);
  const requiredImpliedCap = (costs + 15 * hours) / (drop * share);
  const capHeadroom = 1 - requiredImpliedCap / implied;
  const tier = profit => profit / hours >= 15 ? 'FARM' : profit / hours >= 5 ? 'THIN' : profit > 0 ? 'MARGINAL' : 'SKIP';
  const verdict = tier(net);
  const halfVerdict = tier(halfNet);
  return { share, gross, carry, costs, net, hourly, breakEven, halfNet, verdict, farmPool, halfVerdict, requiredImpliedCap, capHeadroom };
}
if (typeof module === 'object' && module.exports) module.exports = evaluateWallet;
