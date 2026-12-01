(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Metrics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function num(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value == null || value === '') return 0;
    const n = Number(String(value).replace(/[￥¥,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function budgetDiff(budget, actual) {
    return num(budget) - num(actual);
  }

  function execRate(actual, budget, emptyAsZero) {
    const b = num(budget);
    const a = num(actual);
    if (b > 0) return a / b * 100;
    if (emptyAsZero) return 0;
    return a > 0 ? Infinity : 0;
  }

  function diffRate(actual, budget) {
    const b = num(budget);
    if (b <= 0) return null;
    return (num(actual) - b) / b * 100;
  }

  function changeRate(current, base) {
    const b = num(base);
    if (b <= 0) return null;
    return (num(current) - b) / b * 100;
  }

  function sharePct(part, total) {
    const t = num(total);
    if (t <= 0) return 0;
    return num(part) / t * 100;
  }

  function feeRate(cost, revenue) {
    const r = num(revenue);
    if (r <= 0) return null;
    return num(cost) / r * 100;
  }

  function isOverspend(row) {
    const actual = num(row && row.actual);
    const budget = num(row && row.budget);
    if (budget > 0) return actual > budget;
    return actual > 0;
  }

  function withVariance(row, emptyAsZero) {
    const actual = num(row && row.actual);
    const budget = num(row && row.budget);
    return Object.assign({}, row, {
      actual: actual,
      budget: budget,
      diff: budgetDiff(budget, actual),
      diffRate: diffRate(actual, budget),
      rate: execRate(actual, budget, emptyAsZero),
    });
  }

  function anomalyName(row) {
    if (row && row.name) return String(row.name);
    const parts = [row && row.dept, row && (row.type || row.category), row && row.channel].filter(Boolean);
    return parts.join(' · ') || '未命名';
  }

  function rankAnomalies(rows) {
    return (rows || []).filter(isOverspend).map(function (row) {
      const actual = num(row.actual);
      const budget = num(row.budget);
      return Object.assign({}, row, {
        name: anomalyName(row),
        actual: actual,
        budget: budget,
        gap: actual - budget,
        diff: budgetDiff(budget, actual),
        rate: execRate(actual, budget),
      });
    }).sort(function (a, b) {
      if (b.gap !== a.gap) return b.gap - a.gap;
      return String(a.name).localeCompare(String(b.name), 'zh');
    });
  }

  function simulateBudget(actual, budget, nextBudget) {
    const before = withVariance({ actual: actual, budget: budget });
    const after = withVariance({ actual: actual, budget: nextBudget });
    const rateChange = Number.isFinite(before.rate) && Number.isFinite(after.rate)
      ? after.rate - before.rate
      : null;
    return {
      before: before,
      after: after,
      budgetChange: num(nextBudget) - num(budget),
      diffChange: after.diff - before.diff,
      rateChange: rateChange,
    };
  }

  function kpiFromTotals(totalActual, totalBudget) {
    return {
      totalActual: num(totalActual),
      totalBudget: num(totalBudget),
      remaining: budgetDiff(totalBudget, totalActual),
      exec: execRate(totalActual, totalBudget, true),
    };
  }

  return {
    num: num,
    budgetDiff: budgetDiff,
    execRate: execRate,
    diffRate: diffRate,
    changeRate: changeRate,
    sharePct: sharePct,
    feeRate: feeRate,
    isOverspend: isOverspend,
    withVariance: withVariance,
    rankAnomalies: rankAnomalies,
    simulateBudget: simulateBudget,
    kpiFromTotals: kpiFromTotals,
  };
});
