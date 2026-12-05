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
  const verdict = hourly >= 15 ? 'FARM' : hourly >= 5 ? 'THIN' : net > 0 ? 'MARGINAL' : 'SKIP';
  return { share, gross, carry, costs, net, hourly, breakEven, halfNet, verdict };
}
if (typeof module === 'object' && module.exports) module.exports = evaluateWallet;
