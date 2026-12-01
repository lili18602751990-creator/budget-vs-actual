const assert = require('assert');
const M = require('../js/metrics.js');

assert.strictEqual(M.budgetDiff(100, 40), 60);
assert.strictEqual(M.budgetDiff(80, 100), -20);
assert.strictEqual(M.budgetDiff('1,000', '200'), 800);
assert.strictEqual(M.execRate(25, 100), 25);
assert.strictEqual(M.execRate(0, 0), 0);
assert.strictEqual(M.execRate(10, 0), Infinity);
assert.strictEqual(M.execRate(10, 0, true), 0);
assert.strictEqual(M.diffRate(130, 100), 30);
assert.strictEqual(M.diffRate(10, 0), null);
assert.strictEqual(M.changeRate(0, 0), null);
assert.strictEqual(M.sharePct(20, 0), 0);
assert.strictEqual(M.feeRate(10, 0), null);
assert.strictEqual(M.feeRate(25, 100), 25);

const ranked = M.rankAnomalies([
  { dept: '销售一部', type: '差旅费', actual: 10, budget: 30 },
  { dept: '市场部', type: '广告', actual: 80, budget: 50 },
  { dept: '财务部', type: '办公费', actual: 5, budget: 0 },
  { dept: '空', type: '空', actual: 0, budget: 0 },
]);
assert.deepStrictEqual(ranked.map(row => row.name), ['市场部 · 广告', '财务部 · 办公费']);
assert.strictEqual(ranked[0].gap, 30);
assert.strictEqual(ranked[1].gap, 5);
assert.deepStrictEqual(M.rankAnomalies([]), []);
assert.deepStrictEqual(M.rankAnomalies(null), []);

const sim = M.simulateBudget(80, 100, 90);
assert.strictEqual(sim.before.diff, 20);
assert.strictEqual(sim.after.diff, 10);
assert.strictEqual(sim.before.rate, 80);
assert.strictEqual(sim.after.rate, 80 / 90 * 100);
assert.strictEqual(sim.budgetChange, -10);

const kpi = M.kpiFromTotals(50, 0);
assert.strictEqual(kpi.remaining, -50);
assert.strictEqual(kpi.exec, 0);
assert.strictEqual(M.kpiFromTotals(40, 80).exec, 50);

const kinds = M.classifyAnomalies([
  { dept: '产品部', type: '内容制作', year: 2026, month: 12, actual: 86000, budget: 0 },
  { dept: '销售一部', type: '差旅费', year: 2026, month: 1, actual: 200000, budget: 100000 },
  { dept: '销售一部', type: '差旅费', year: 2026, month: 2, actual: 180000, budget: 100000 },
  { dept: '销售一部', type: '差旅费', year: 2026, month: 3, actual: 190000, budget: 100000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 1, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 2, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 3, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 4, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 5, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 6, actual: 10000, budget: 20000 },
  { dept: '市场部', type: '办公费', year: 2026, month: 7, actual: 80000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 1, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 2, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 3, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 4, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 5, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 6, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 7, actual: 1000, budget: 20000 },
  { dept: '履约一部', type: '快递费', year: 2026, month: 8, actual: 1000, budget: 20000 },
]).map(row => row.kind);
assert.ok(kinds.indexOf('无预算支出') >= 0);
assert.ok(kinds.indexOf('大额超支') >= 0);
assert.ok(kinds.indexOf('连续超支') >= 0);
assert.ok(kinds.indexOf('突增') >= 0);
assert.ok(kinds.indexOf('执行滞后') >= 0);

console.log('metrics ok');
